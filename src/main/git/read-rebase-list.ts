import { splitCommitMessage } from '../../shared/commit-message'
import type { RebaseList, RebaseListFrom, RebaseListRow } from '../../shared/rebase-list'
import { commitOfFields, LOG_FIELDS } from './commit-log'
import { readGitSwitch } from './git-switch'
import { writeHandChanges } from './hand-changes'
import { movesWith, readKeepsMergesSetting, readListedRange, type ListedRange } from './listed-range'
import { readHeadRef, readMovableBranches } from './movable-branches'
import { readFirstParentHashes } from './rebase-block'
import { requirePlaceCommit } from './rebase-place'
import { readRemoteRefsOfHead, type RemoteRef } from './rewrite-details'
import { readGitOutput, runGit, type GitRepository } from './run-git'

// What `{ unpushed: true }` lists when there is nothing unpushed to show.
const DEFAULT_COUNT = 10

const ROW_FIELDS = [...LOG_FIELDS, '%B']

async function readLines(
    repository: GitRepository,
    gitArguments: string[],
    stdin?: string
): Promise<string[]> {
    const result = await runGit({ ...repository, gitArguments, stdin })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return result.stdout
        .toString()
        .split('\n')
        .filter((line) => line !== '')
}

export async function logRows(
    repository: GitRepository,
    revisionArguments: string[],
    stdin?: string
): Promise<RebaseListRow[]> {
    const result = await runGit({
        ...repository,
        gitArguments: [
            '--no-optional-locks',
            'log',
            '--decorate=full',
            '--no-show-signature',
            '--encoding=UTF-8',
            `--format=${ROW_FIELDS.join('%x00')}`,
            '-z',
            ...revisionArguments
        ],
        stdin
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    const fields = result.stdout.toString().split('\0')
    const rows: RebaseListRow[] = []
    for (let start = 0; start + ROW_FIELDS.length <= fields.length; start += ROW_FIELDS.length) {
        const commit = commitOfFields(fields.slice(start, start + LOG_FIELDS.length))
        rows.push({
            ...commit,
            isMerge: commit.parentHashes.length > 1,
            message: splitCommitMessage(fields[start + LOG_FIELDS.length]),
            leftOut: null,
            isAlreadyThere: false
        })
    }
    return rows
}

// `limitArguments` follow HEAD: how far back the rows go.
function readRows(repository: GitRepository, limitArguments: string[]): Promise<RebaseListRow[]> {
    return logRows(repository, ['--first-parent', 'HEAD', ...limitArguments])
}

async function readRequestedRows(
    repository: GitRepository,
    from: Exclude<RebaseListFrom, { onto: unknown }>,
    remoteRefs: RemoteRef[]
): Promise<RebaseListRow[]> {
    if ('count' in from) return readRows(repository, [`--max-count=${from.count}`])
    if ('unpushed' in from) {
        const unpushed =
            remoteRefs.length === 0
                ? []
                : await readLines(repository, [
                      'rev-list',
                      '--first-parent',
                      'HEAD',
                      '--not',
                      ...remoteRefs.map(({ ref }) => ref)
                  ])
        return readRows(repository, [`--max-count=${unpushed.length || DEFAULT_COUNT}`])
    }
    const hashes = await readFirstParentHashes(repository, from.oldestHash, 'HEAD')
    if (hashes.at(-1) !== from.oldestHash) throw new Error("The list can't start at this commit")
    return readRows(repository, ['--not', `${from.oldestHash}^@`])
}

type ListedRows = Pick<
    RebaseList,
    'headHash' | 'baseHash' | 'onto' | 'keepsMerges' | 'rows' | 'leftOffCount' | 'hasOlder'
>

/** The rows of a list of the commits the place `onto` doesn't have. */
async function readOntoRows(
    repository: GitRepository,
    { onto, keepsMerges: chosen, oldestHash }: Extract<RebaseListFrom, { onto: unknown }>
): Promise<ListedRows & { range: ListedRange }> {
    const [headHash, ontoHash, keepsMerges] = await Promise.all([
        readGitOutput(repository, ['rev-parse', 'HEAD']).then((output) => output.trim()),
        requirePlaceCommit(repository, onto),
        chosen ?? readKeepsMergesSetting(repository)
    ])
    const range = await readListedRange(repository, {
        headHash,
        baseHash: null,
        ontoHash,
        oldestHash: oldestHash ?? null,
        keepsMerges
    })
    if (oldestHash !== undefined && !range.rows.some((row) => row.hash === oldestHash)) {
        throw new Error("The list can't start at this commit")
    }

    // A merge of commits the place has is left out, unless someone changed something in it by hand.
    const merged = range.rows.filter((row) => range.mergedFromOnto.has(row.hash))
    const handChanges = await writeHandChanges(repository, merged, () => true)
    for (const { hash } of merged) if (!handChanges.has(hash)) range.leftOut.set(hash, 'merge')

    const newestFirst = range.rows.map((row) => row.hash).reverse()
    // With no revision to read, git log would show HEAD.
    const rows =
        newestFirst.length === 0
            ? []
            : await logRows(
                  repository,
                  ['--no-walk=unsorted', '--stdin'],
                  newestFirst.map((hash) => `${hash}\n`).join('')
              )
    return {
        headHash,
        baseHash: range.baseHash,
        onto: {
            kind: onto.kind,
            name: onto.name,
            commitHash: ontoHash,
            oldestHash: range.leftOffCount === 0 ? null : oldestHash!
        },
        keepsMerges,
        rows: rows.map((row) => ({
            ...row,
            leftOut: range.leftOut.get(row.hash) === 'merge' ? 'merge' : null,
            isAlreadyThere: range.copies.has(row.hash)
        })),
        leftOffCount: range.leftOffCount,
        hasOlder: false,
        range
    }
}

// The rows that a remote branch of HEAD already has.
async function readPushedRows(
    repository: GitRepository,
    rows: RebaseListRow[],
    { baseHash, onto }: Pick<RebaseList, 'baseHash' | 'onto'>,
    remoteRefs: RemoteRef[]
): Promise<Pick<RebaseList, 'pushedTo' | 'pushedHashes'>> {
    // Rows onto another place can have come in through a merge.
    const firstParent = onto === null ? ['--first-parent'] : []
    const excluded = onto?.commitHash ?? baseHash
    let pushedTo: string | null = null
    const pushedHashes = new Set<string>()
    for (const { remote, ref } of remoteRefs) {
        const unpushed = new Set(
            await readLines(repository, [
                'rev-list',
                ...firstParent,
                'HEAD',
                '--not',
                ref,
                ...(excluded === null ? [] : [excluded])
            ])
        )
        for (const { hash } of rows) {
            if (unpushed.has(hash)) continue
            pushedTo ??= remote
            pushedHashes.add(hash)
        }
    }
    return { pushedTo, pushedHashes: [...pushedHashes] }
}

// For each row, the local branches and tags that have it, leaving out the current branch.
async function readKeptBy(
    repository: GitRepository,
    rows: RebaseListRow[],
    excludedHash: string | null,
    headRef: string | null
): Promise<Record<string, string[]>> {
    const refs = (
        await readLines(repository, [
            'for-each-ref',
            '--format=%(refname)%00%(objectname)%00%(*objectname)',
            'refs/heads',
            'refs/tags'
        ])
    )
        .map((line) => line.split('\0'))
        .filter(([ref]) => ref !== headRef)
    const holders = new Map<string, Set<string>>()
    const hold = (commitHash: string, names: Iterable<string>): void => {
        const held = holders.get(commitHash) ?? new Set()
        holders.set(commitHash, held)
        for (const name of names) held.add(name)
    }
    for (const [ref, objectHash, taggedHash] of refs) {
        hold(taggedHash || objectHash, [ref.replace(/^refs\/(heads|tags)\//, '')])
    }
    if (refs.length > 0) {
        // Children come before parents, so each commit's refs are complete when they are passed on.
        const commits = await readLines(
            repository,
            ['rev-list', '--topo-order', '--parents', '--stdin'],
            [...holders.keys(), ...(excludedHash === null ? [] : [`^${excludedHash}`])]
                .map((revision) => `${revision}\n`)
                .join('')
        )
        for (const line of commits) {
            const [commitHash, ...parentHashes] = line.split(' ')
            const held = holders.get(commitHash)
            if (held !== undefined) for (const parentHash of parentHashes) hold(parentHash, held)
        }
    }
    return Object.fromEntries(rows.map(({ hash }) => [hash, [...(holders.get(hash) ?? [])]]))
}

async function readMovableByCommit(
    repository: GitRepository,
    excludedHash: string | null,
    // The range of a list rebased onto another place, or null for any other list.
    ontoRange: (ListedRange & { keepsMerges: boolean }) | null
): Promise<Record<string, string[]>> {
    const range = excludedHash === null ? 'HEAD' : `${excludedHash}..HEAD`
    let hashes = await readLines(repository, ['rev-list', '--end-of-options', range])
    if (ontoRange !== null) {
        hashes = hashes.filter((hash) => movesWith(ontoRange, ontoRange.keepsMerges, hash) !== null)
    }
    const movable: Record<string, string[]> = {}
    for (const { name, tipHash } of await readMovableBranches(repository, new Set(hashes))) {
        ;(movable[tipHash] ??= []).push(name)
    }
    return movable
}

/** The commits an interactive rebase would list. */
export async function readRebaseList(repository: GitRepository, from: RebaseListFrom): Promise<RebaseList> {
    const headRef = await readHeadRef(repository)
    const remoteRefs = headRef === null ? [] : await readRemoteRefsOfHead(repository, headRef)

    let listed: ListedRows
    let ontoRange: (ListedRange & { keepsMerges: boolean }) | null = null
    if ('onto' in from) {
        const { range, ...rows } = await readOntoRows(repository, from)
        listed = rows
        ontoRange = { ...range, keepsMerges: rows.keepsMerges }
    } else {
        const rows = await readRequestedRows(repository, from, remoteRefs)
        const baseHash = rows.at(-1)!.parentHashes[0] ?? null
        listed = {
            headHash: rows[0].hash,
            baseHash,
            onto: null,
            keepsMerges: true,
            rows,
            leftOffCount: 0,
            hasOlder: baseHash !== null
        }
    }

    const excludedHash = listed.onto?.commitHash ?? listed.baseHash
    const [pushed, keptBy, movableBranches, movesBranchesByDefault, placesFixups] = await Promise.all([
        readPushedRows(repository, listed.rows, listed, remoteRefs),
        readKeptBy(repository, listed.rows, excludedHash, headRef),
        readMovableByCommit(repository, excludedHash, ontoRange),
        readGitSwitch(repository, 'rebase.updateRefs', false),
        readGitSwitch(repository, 'rebase.autoSquash', true)
    ])
    return {
        ...listed,
        branchName: headRef?.replace(/^refs\/heads\//, '') ?? null,
        ...pushed,
        keptBy,
        movableBranches,
        movesBranchesByDefault,
        placesFixups
    }
}
