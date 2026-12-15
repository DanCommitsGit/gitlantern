import type { CommandRecord } from '../../shared/command-record'
import { deleteReflogEntriesAction, formatCommand } from '../../shared/git-actions'
import { fullRefOf, shortRefOf } from '../../shared/reflog-names'
import type { Reflog, ReflogEntryReference, ReflogMove, ReflogSource } from '../../shared/reflog-types'
import { withoutUrlCredentials } from '../../shared/url-credentials'
import { readLostCommits } from './lost-commits'
import { readReflogFileEntries } from './reflog-file'
import {
    branchNamesOfHeadEntries,
    endsInsideRebase,
    ENTRY_FIELDS,
    parseReflogEntries,
    groupedByRebase,
    type ReflogLogEntry
} from './reflog-moves'
import { runAction } from './run-action'
import { runGit, type GitRepository } from './run-git'

// shortcut: each reset's commit counts take a git command, so only the newest resets get them. Older ones show without.
const MAX_COUNTED_RESETS = 100
const PARALLEL_COUNTS = 8

async function readResetCounts(
    repository: GitRepository,
    fromHash: string,
    toHash: string
): Promise<ReflogMove['reset']> {
    if (fromHash === toHash) return { removed: 0, added: 0 }
    const result = await runGit({
        ...repository,
        gitArguments: [
            '--no-optional-locks',
            'rev-list',
            '--left-right',
            '--count',
            `${fromHash}...${toHash}`,
            '--'
        ]
    })
    if (result.exitCode !== 0) return undefined
    const [removed, added] = result.stdout.toString().trim().split(/\s+/).map(Number)
    return { removed, added }
}

async function readResets(
    repository: GitRepository,
    source: ReflogSource,
    entries: readonly ReflogLogEntry[]
): Promise<Map<ReflogLogEntry, ReflogMove['reset']>> {
    if (!entries.some((entry) => entry.message.startsWith('reset: '))) return new Map()
    const fileEntries = await readReflogFileEntries(repository, source)
    const resets = entries
        .flatMap((entry, index) => {
            if (!entry.message.startsWith('reset: ')) return []
            // Without a matching file line, the next older entry stands in, which is wrong if an entry between them was deleted.
            const fromHash =
                fileEntries[index]?.toHash === entry.commit.hash
                    ? fileEntries[index].fromHash
                    : entries[index + 1]?.commit.hash
            return fromHash !== undefined && !/^0+$/.test(fromHash) ? [{ entry, fromHash }] : []
        })
        .slice(0, MAX_COUNTED_RESETS)
    const counts = new Map<ReflogLogEntry, ReflogMove['reset']>()
    for (let start = 0; start < resets.length; start += PARALLEL_COUNTS) {
        await Promise.all(
            resets.slice(start, start + PARALLEL_COUNTS).map(async ({ entry, fromHash }) => {
                counts.set(entry, await readResetCounts(repository, fromHash, entry.commit.hash))
            })
        )
    }
    return counts
}

function messageOf(entry: ReflogLogEntry): string {
    // A clone's message holds the URL it cloned from.
    return withoutUrlCredentials(entry.message)
}

async function readCurrentBranchName(repository: GitRepository): Promise<string | null> {
    const result = await runGit({
        ...repository,
        gitArguments: ['--no-optional-locks', 'symbolic-ref', '-q', '--short', 'HEAD']
    })
    return result.exitCode === 0 ? result.stdout.toString().trim() : null
}

/**
 * The newest `limit` entries of the reflog as moves, or all of them when `limit` is null. A longer list is read again
 * from the start, because a move's branch, reset counts and rebase come from the entries around it.
 */
export async function readReflogMoves(
    repository: GitRepository,
    source: ReflogSource,
    limit: number | null
): Promise<Reflog> {
    const ref = fullRefOf(source)
    const typedArguments = ['reflog', 'show', shortRefOf(source)]
    const gitArguments = [
        '--no-optional-locks',
        'log',
        '--walk-reflogs',
        '--date=unix',
        '--decorate=full',
        // log.showSignature would print gpg output into the parsed text.
        '--no-show-signature',
        // One more than asked for, which tells whether there are older entries and what the oldest reset moved from.
        ...(limit === null ? [] : [`--max-count=${limit + 1}`]),
        `--format=${ENTRY_FIELDS.join('%x00')}`,
        '-z',
        ref,
        '--'
    ]
    const result = await runGit({ ...repository, gitArguments })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    const readEntries = parseReflogEntries(result.stdout.toString())
    const entries = limit === null ? readEntries : readEntries.slice(0, limit)
    // Without the start, a rebase's entries are listed and deleted one by one.
    if (limit !== null && readEntries.length > entries.length && endsInsideRebase(entries)) {
        return readReflogMoves(repository, source, limit * 2)
    }
    const branchNames =
        source.kind === 'head'
            ? branchNamesOfHeadEntries(entries, await readCurrentBranchName(repository))
            : entries.map(() => source.name)
    const branchNameOf = new Map(entries.map((entry, index) => [entry, branchNames[index]]))
    const positionOf = new Map(entries.map((entry, index) => [entry, index]))
    const [resets, lostHashes] = await Promise.all([
        readResets(repository, source, readEntries),
        readLostCommits(
            repository,
            entries.map((entry) => entry.commit.hash)
        )
    ])

    return {
        moves: groupedByRebase(entries).map(([entry, ...rest]) => ({
            entries: [entry, ...rest].map((grouped) => ({
                position: positionOf.get(grouped)!,
                hash: grouped.commit.hash,
                message: messageOf(grouped),
                time: grouped.time
            })),
            commit: entry.commit,
            message: messageOf(entry),
            time: entry.time,
            branchName: branchNameOf.get(entry) ?? null,
            reset: resets.get(entry),
            isLost: lostHashes.has(entry.commit.hash)
        })),
        hasMore: readEntries.length > entries.length,
        record: {
            typedCommand: formatCommand(typedArguments),
            ranCommand: formatCommand(gitArguments),
            exactCommand: formatCommand(result.fullArguments),
            differsFromTyped: true,
            exitCode: 0,
            output: '',
            finishedAt: Date.now()
        }
    }
}

/** Deletes entries from a reflog, after checking that each position still holds the entry the caller read. */
export async function deleteReflogEntries(
    repository: GitRepository,
    source: ReflogSource,
    expected: readonly ReflogEntryReference[]
): Promise<CommandRecord> {
    // Without its newest entry, git shows the ref on a commit the ref isn't on.
    if (expected.some(({ position }) => position === 0)) throw new Error("The newest entry can't be deleted")
    // If a position is named twice, git deletes another entry too.
    if (new Set(expected.map(({ position }) => position)).size !== expected.length)
        throw new Error('A reflog entry can only be named once')
    const result = await runGit({
        ...repository,
        gitArguments: [
            '--no-optional-locks',
            'log',
            '--walk-reflogs',
            '--date=unix',
            '--no-show-signature',
            `--max-count=${Math.max(...expected.map(({ position }) => position)) + 1}`,
            `--format=${ENTRY_FIELDS.join('%x00')}`,
            '-z',
            fullRefOf(source),
            '--'
        ]
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    const entries = parseReflogEntries(result.stdout.toString())
    const isUnchanged = expected.every(({ position, hash, message, time }) => {
        const entry = entries.at(position)
        return entry?.commit.hash === hash && messageOf(entry) === message && entry.time === time
    })
    if (!isUnchanged) throw new Error('The reflog changed since the list was read. Try again.')
    return runAction(
        repository,
        deleteReflogEntriesAction(
            source,
            expected.map(({ position }) => position)
        )
    )
}
