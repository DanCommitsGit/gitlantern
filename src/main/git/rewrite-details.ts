import { splitCommitMessage } from '../../shared/commit-message'
import type { RewriteBlocks, RewriteDetails } from '../../shared/rewrite-types'
import { isAncestor } from './is-ancestor'
import { remoteHolding } from './last-commit'
import { readGitOutput, runGit, type GitRepository } from './run-git'

export async function readRewriteBlocks(
    repository: GitRepository,
    commitHash: string
): Promise<RewriteBlocks> {
    return {
        reword: (await isAncestor(repository, commitHash, 'HEAD')) ? null : 'not-on-current-branch'
    }
}

// The current branch's ref, or null when no branch is checked out.
async function readHeadRef(repository: GitRepository): Promise<string | null> {
    const result = await runGit({ ...repository, gitArguments: ['symbolic-ref', '-q', 'HEAD'] })
    return result.stdout.toString().trim() || null
}

// The remote of the current branch's upstream or push branch, when either has the commit.
async function readPushedTo(
    repository: GitRepository,
    headRef: string,
    commitHash: string
): Promise<string | null> {
    const output = await readGitOutput(repository, [
        'for-each-ref',
        '--format=%(push)%00%(upstream)',
        headRef
    ])
    const remotes = (await readGitOutput(repository, ['remote']))
        .split('\n')
        .filter((remote) => remote !== '')
    for (const ref of output.replace(/\n$/, '').split('\0')) {
        // null for no ref and for a local upstream.
        const remote = remoteHolding([ref], remotes)
        if (remote === null) continue
        // The ref can be gone, which leaves git nothing to compare with.
        const exists = await runGit({ ...repository, gitArguments: ['rev-parse', '--verify', '-q', ref] })
        if (exists.exitCode === 0 && (await isAncestor(repository, commitHash, ref))) return remote
    }
    return null
}

// The other local branches and the tags that have the commit.
async function readKeptBy(
    repository: GitRepository,
    headRef: string | null,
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
        .filter((ref) => ref !== '' && ref !== headRef)
        .map((ref) => ref.replace(/^refs\/(heads|tags)\//, ''))
}

export async function readRewriteDetails(
    repository: GitRepository,
    commitHash: string
): Promise<RewriteDetails> {
    const [parents, message] = (
        await readGitOutput(repository, [
            'log',
            '-1',
            '--no-show-signature',
            '--encoding=UTF-8',
            '--format=%P%x00%B',
            '--end-of-options',
            commitHash
        ])
    ).split('\0')
    const headHash = (await readGitOutput(repository, ['rev-parse', 'HEAD'])).trim()
    const laterMerges = await readGitOutput(repository, [
        'rev-list',
        '--max-count=1',
        '--merges',
        '--ancestry-path',
        '--end-of-options',
        `${commitHash}..HEAD`
    ])
    const parentHashes = parents === '' ? [] : parents.split(' ')
    const headRef = await readHeadRef(repository)

    return {
        message: splitCommitMessage(message),
        headHash,
        parentHash: parentHashes[0] ?? null,
        hasMerge: parentHashes.length > 1 || laterMerges !== '',
        pushedTo: headRef === null ? null : await readPushedTo(repository, headRef, commitHash),
        keptBy: await readKeptBy(repository, headRef, commitHash)
    }
}
