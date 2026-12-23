import { splitCommitMessage } from '../../shared/commit-message'
import type { RebaseList, RebaseListFrom, RebaseListRow } from '../../shared/rebase-list'
import { commitOfFields, LOG_FIELDS } from './commit-log'
import { readGitSwitch } from './git-switch'
import { readHeadRef, readMovableBranches } from './movable-branches'
import { readFirstParentHashes } from './rebase-block'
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

// `limitArguments` follow HEAD: how far back the rows go.
async function readRows(repository: GitRepository, limitArguments: string[]): Promise<RebaseListRow[]> {
    const output = await readGitOutput(repository, [
        '--no-optional-locks',
        'log',
        '--first-parent',
        '--decorate=full',
        '--no-show-signature',
        '--encoding=UTF-8',
        `--format=${ROW_FIELDS.join('%x00')}`,
        '-z',
        'HEAD',
        ...limitArguments
    ])
    const fields = output.split('\0')
    const rows: RebaseListRow[] = []
    for (let start = 0; start + ROW_FIELDS.length <= fields.length; start += ROW_FIELDS.length) {
        const commit = commitOfFields(fields.slice(start, start + LOG_FIELDS.length))
        rows.push({
            ...commit,
            isMerge: commit.parentHashes.length > 1,
            message: splitCommitMessage(fields[start + LOG_FIELDS.length])
        })
    }
    return rows
}

async function readRequestedRows(
    repository: GitRepository,
    from: RebaseListFrom,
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

// The rows that a remote branch of HEAD already has.
async function readPushedRows(
    repository: GitRepository,
    rows: RebaseListRow[],
    baseHash: string | null,
    remoteRefs: RemoteRef[]
): Promise<Pick<RebaseList, 'pushedTo' | 'pushedHashes'>> {
    let pushedTo: string | null = null
    const pushedHashes = new Set<string>()
    for (const { remote, ref } of remoteRefs) {
        const unpushed = new Set(
            await readLines(repository, [
                'rev-list',
                '--first-parent',
                'HEAD',
                '--not',
                ref,
                ...(baseHash === null ? [] : [baseHash])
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
    baseHash: string | null,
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
            [...holders.keys(), ...(baseHash === null ? [] : [`^${baseHash}`])]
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
    baseHash: string | null
): Promise<Record<string, string[]>> {
    const range = baseHash === null ? 'HEAD' : `${baseHash}..HEAD`
    const hashes = await readLines(repository, ['rev-list', '--end-of-options', range])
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
    const rows = await readRequestedRows(repository, from, remoteRefs)
    const baseHash = rows.at(-1)!.parentHashes[0] ?? null
    const [pushed, keptBy, movableBranches, movesBranchesByDefault, placesFixups] = await Promise.all([
        readPushedRows(repository, rows, baseHash, remoteRefs),
        readKeptBy(repository, rows, baseHash, headRef),
        readMovableByCommit(repository, baseHash),
        readGitSwitch(repository, 'rebase.updateRefs', false),
        readGitSwitch(repository, 'rebase.autoSquash', true)
    ])
    return {
        headHash: rows[0].hash,
        branchName: headRef?.replace(/^refs\/heads\//, '') ?? null,
        baseHash,
        rows,
        hasOlder: baseHash !== null,
        ...pushed,
        keptBy,
        movableBranches,
        movesBranchesByDefault,
        placesFixups
    }
}
