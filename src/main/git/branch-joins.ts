import { existsSync } from 'node:fs'
import type { MergePreview } from '../../shared/gitlantern-api'
import { readGitOutput, runGit, type GitRepository } from './run-git'

function branchRef(branchName: string): string {
    return `refs/heads/${branchName}`
}

async function isAncestor(repository: GitRepository, ancestor: string, descendant: string): Promise<boolean> {
    const result = await runGit({
        ...repository,
        gitArguments: ['merge-base', '--is-ancestor', ancestor, descendant]
    })
    return result.exitCode === 0
}

// git merge-tree exits with 0 for a clean merge and 1 for conflicts, and lists the conflicting files after the tree it
// wrote. Other exit codes, as for branches with no common history, mean it couldn't tell.
async function readConflictingPaths(repository: GitRepository, branchName: string): Promise<string[] | null> {
    const result = await runGit({
        ...repository,
        gitArguments: [
            'merge-tree',
            '--write-tree',
            '-z',
            '--name-only',
            '--no-messages',
            'HEAD',
            branchRef(branchName)
        ]
    })
    if (result.exitCode === 0) return []
    if (result.exitCode !== 1) return null
    const [, ...paths] = result.stdout.toString().split('\0')
    return [...new Set(paths.filter((path) => path !== ''))]
}

// The message git merge would write, from git fmt-merge-msg so merge.suppressDest and merge.log apply.
async function readMergeMessage(repository: GitRepository, branchName: string): Promise<string> {
    const commitHash = (
        await readGitOutput(repository, ['rev-parse', '--verify', `${branchRef(branchName)}^{commit}`])
    ).trim()
    const result = await runGit({
        ...repository,
        gitArguments: ['fmt-merge-msg'],
        stdin: `${commitHash}\t\tbranch '${branchName}'\n`
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return result.stdout.toString().trimEnd()
}

export async function readMergePreview(repository: GitRepository, branchName: string): Promise<MergePreview> {
    const ref = branchRef(branchName)
    const isMerged = await isAncestor(repository, ref, 'HEAD')
    return {
        message: await readMergeMessage(repository, branchName),
        isMerged,
        canFastForward: !isMerged && (await isAncestor(repository, 'HEAD', ref)),
        conflictingPaths: isMerged ? [] : await readConflictingPaths(repository, branchName)
    }
}

async function gitPath(repository: GitRepository, name: string): Promise<string> {
    return (
        await readGitOutput(repository, ['rev-parse', '--path-format=absolute', '--git-path', name])
    ).trim()
}

// Whether a merge or rebase stopped partway, leaving files to resolve or a step to finish or abort.
export async function readJoinStop(
    repository: GitRepository
): Promise<{ isStopped: boolean; hasConflicts: boolean }> {
    const conflicted = await readGitOutput(repository, [
        '--no-optional-locks',
        'diff',
        '--name-only',
        '--diff-filter=U'
    ])
    const hasConflicts = conflicted.trim() !== ''
    const mergeHead = await runGit({
        ...repository,
        gitArguments: ['rev-parse', '-q', '--verify', 'MERGE_HEAD']
    })
    const isRebasing =
        existsSync(await gitPath(repository, 'rebase-merge')) ||
        existsSync(await gitPath(repository, 'rebase-apply'))
    return { isStopped: hasConflicts || mergeHead.exitCode === 0 || isRebasing, hasConflicts }
}
