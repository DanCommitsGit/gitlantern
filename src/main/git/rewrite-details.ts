import {
    oneLineSummary,
    splitCommitMessage,
    squashedMessage,
    type CommitMessage
} from '../../shared/commit-message'
import { REWRITE_BLOCK_REASONS, type RewriteBlock, type RewriteKind } from '../../shared/rewrite-blocks'
import type { RewriteDetails, SquashDetails } from '../../shared/rewrite-types'
import { readDropBlock } from './drop-block'
import { readRebaseBlock } from './rebase-block'
import { readGitSwitch } from './git-switch'
import { isAncestor } from './is-ancestor'
import { remoteHolding } from './last-commit'
import { readHeadRef, readMovableBranches } from './movable-branches'
import { readGitOutput, runGit, type GitRepository } from './run-git'
import { readParentHashes, readSquashBlock } from './squash-block'

/** Why the commit can't be rewritten that way, or null when it can. */
export async function readRewriteBlock(
    repository: GitRepository,
    kind: RewriteKind,
    commitHash: string
): Promise<RewriteBlock | null> {
    if (kind === 'drop') return readDropBlock(repository, commitHash, 'HEAD')
    if (kind === 'rebase') return readRebaseBlock(repository, commitHash, 'HEAD')
    // Only squashing reads the later commits.
    if (kind === 'squash') return readSquashBlock(repository, commitHash, 'HEAD')
    return (await isAncestor(repository, commitHash, 'HEAD')) ? null : 'not-on-current-branch'
}

async function readMessage(repository: GitRepository, commitHash: string): Promise<CommitMessage> {
    const message = await readGitOutput(repository, [
        'log',
        '-1',
        '--no-show-signature',
        '--encoding=UTF-8',
        '--format=%B',
        '--end-of-options',
        commitHash
    ])
    return splitCommitMessage(message)
}

export interface RemoteRef {
    remote: string
    ref: string
}

/** The current branch's push branch and upstream that are remote branches and exist. */
export async function readRemoteRefsOfHead(repository: GitRepository, headRef: string): Promise<RemoteRef[]> {
    const output = await readGitOutput(repository, [
        'for-each-ref',
        '--format=%(push)%00%(upstream)',
        headRef
    ])
    const remotes = (await readGitOutput(repository, ['remote']))
        .split('\n')
        .filter((remote) => remote !== '')
    const remoteRefs: RemoteRef[] = []
    for (const ref of new Set(output.replace(/\n$/, '').split('\0'))) {
        // null for no ref and for a local upstream.
        const remote = remoteHolding([ref], remotes)
        if (remote === null) continue
        // The ref can be gone, which leaves git nothing to compare with.
        const exists = await runGit({ ...repository, gitArguments: ['rev-parse', '--verify', '-q', ref] })
        if (exists.exitCode === 0) remoteRefs.push({ remote, ref })
    }
    return remoteRefs
}

// The remote of the current branch's upstream or push branch, when either has the commit.
async function readPushedTo(
    repository: GitRepository,
    headRef: string,
    commitHash: string
): Promise<string | null> {
    for (const { remote, ref } of await readRemoteRefsOfHead(repository, headRef)) {
        if (await isAncestor(repository, commitHash, ref)) return remote
    }
    return null
}

// The local branches and the tags that have the commit, leaving out `movingRefs`.
async function readKeptBy(
    repository: GitRepository,
    movingRefs: (string | null)[],
    commitHash: string
): Promise<string[]> {
    const output = await readGitOutput(repository, [
        'for-each-ref',
        `--contains=${commitHash}`,
        '--format=%(refname)',
        'refs/heads',
        'refs/tags'
    ])
    return output
        .split('\n')
        .filter((ref) => ref !== '' && !movingRefs.includes(ref))
        .map((ref) => ref.replace(/^refs\/(heads|tags)\//, ''))
}

export async function readRewriteDetails(
    repository: GitRepository,
    commitHash: string,
    // A dropped commit has no new commit, so a branch at it stays.
    isDropped = false
): Promise<RewriteDetails> {
    const [parentHashes, headHash, laterMerges, laterHashes, headRef, message, movesBranchesByDefault] =
        await Promise.all([
            readParentHashes(repository, commitHash),
            readGitOutput(repository, ['rev-parse', 'HEAD']),
            readGitOutput(repository, [
                'rev-list',
                '--max-count=1',
                '--merges',
                '--ancestry-path',
                '--end-of-options',
                `${commitHash}..HEAD`
            ]),
            readGitOutput(repository, [
                'rev-list',
                '--ancestry-path',
                '--end-of-options',
                `${commitHash}..HEAD`
            ]),
            readHeadRef(repository),
            readMessage(repository, commitHash),
            readGitSwitch(repository, 'rebase.updateRefs', false)
        ])
    const [movable, pushedTo] = await Promise.all([
        readMovableBranches(
            repository,
            new Set([...(isDropped ? [] : [commitHash]), ...laterHashes.split('\n')])
        ),
        headRef === null ? null : readPushedTo(repository, headRef, commitHash)
    ])
    const movableBranches = movable.map((branch) => branch.name)

    return {
        message,
        headHash: headHash.trim(),
        parentHash: parentHashes[0] ?? null,
        hasMerge: parentHashes.length > 1 || laterMerges !== '',
        pushedTo,
        keptBy: await readKeptBy(
            repository,
            [headRef, ...movableBranches.map((name) => `refs/heads/${name}`)],
            commitHash
        ),
        movableBranches,
        movesBranchesByDefault
    }
}

/** What there is to know before squashing a commit into the one before it. Throws on the first commit. */
export async function readSquashDetails(
    repository: GitRepository,
    commitHash: string
): Promise<SquashDetails> {
    const [previousHash] = await readParentHashes(repository, commitHash)
    if (previousHash === undefined) throw new Error(REWRITE_BLOCK_REASONS.squash['first-commit'])
    const [previous, message] = await Promise.all([
        // The previous commit is the oldest one that changes.
        readRewriteDetails(repository, previousHash),
        readMessage(repository, commitHash)
    ])
    return {
        ...previous,
        message: squashedMessage(previous.message, message),
        previousHash,
        previousSummary: oneLineSummary(previous.message.summary),
        commitSummary: oneLineSummary(message.summary)
    }
}
