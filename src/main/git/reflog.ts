import { formatCommand } from '../../shared/git-actions'
import type { Reflog, ReflogMove, ReflogSource } from '../../shared/reflog-types'
import { withoutUrlCredentials } from '../../shared/url-credentials'
import { readLostCommits } from './lost-commits'
import {
    branchNamesOfHeadEntries,
    ENTRY_FIELDS,
    parseReflogEntries,
    withRebasesCollapsed,
    type ReflogLogEntry
} from './reflog-moves'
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
    entries: readonly ReflogLogEntry[]
): Promise<Map<ReflogLogEntry, ReflogMove['reset']>> {
    const resets = entries
        .flatMap((entry, index) => {
            const older = entries[index + 1]
            return entry.message.startsWith('reset: ') && older !== undefined
                ? [{ entry, fromHash: older.commit.hash }]
                : []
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

async function readCurrentBranchName(repository: GitRepository): Promise<string | null> {
    const result = await runGit({
        ...repository,
        gitArguments: ['--no-optional-locks', 'symbolic-ref', '-q', '--short', 'HEAD']
    })
    return result.exitCode === 0 ? result.stdout.toString().trim() : null
}

// The full name, so a branch name can't be read as an option or as a tag.
function fullRefOf(source: ReflogSource): string {
    if (source.kind === 'head') return 'HEAD'
    return `refs/${source.kind === 'branch' ? 'heads' : 'remotes'}/${source.name}`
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
    const typedArguments = ['reflog', 'show', source.kind === 'head' ? 'HEAD' : source.name]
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
    const branchNames =
        source.kind === 'head'
            ? branchNamesOfHeadEntries(entries, await readCurrentBranchName(repository))
            : entries.map(() => source.name)
    const branchNameOf = new Map(entries.map((entry, index) => [entry, branchNames[index]]))
    const name = source.kind === 'head' ? 'HEAD' : source.name
    const selectorOf = new Map(entries.map((entry, index) => [entry, `${name}@{${index}}`]))
    const [resets, lostHashes] = await Promise.all([
        readResets(repository, readEntries),
        readLostCommits(
            repository,
            entries.map((entry) => entry.commit.hash)
        )
    ])

    return {
        moves: withRebasesCollapsed(entries).map((entry) => ({
            selector: selectorOf.get(entry)!,
            commit: entry.commit,
            // A clone's message holds the URL it cloned from.
            message: withoutUrlCredentials(entry.message),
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
