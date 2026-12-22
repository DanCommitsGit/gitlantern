import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readGitBoolean } from '../../shared/git-boolean'
import type { FastForwardMode } from '../../shared/git-actions'
import type { MergePreview } from '../../shared/gitlantern-api'
import type { SquashMessage } from '../../shared/settings'
import { readConfigList, type ConfigListEntry } from './config-list'
import { readGitFolders } from './git-folders'
import { splitCommitMessage } from '../../shared/commit-message'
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

/** What the merge.ff setting says. Git counts a value it doesn't recognize as allowing a fast-forward. */
export function fastForwardModeOf(entries: readonly ConfigListEntry[]): FastForwardMode {
    const setting = entries.findLast(({ name }) => name === 'merge.ff')
    if (setting === undefined) return 'allowed'
    if (setting.value === 'only') return 'only'
    return readGitBoolean(setting) === 'false' ? 'never' : 'allowed'
}

export async function readMergePreview(repository: GitRepository, branchName: string): Promise<MergePreview> {
    const ref = branchRef(branchName)
    const isMerged = await isAncestor(repository, ref, 'HEAD')
    return {
        message: await readMergeMessage(repository, branchName),
        isMerged,
        canFastForward: !isMerged && (await isAncestor(repository, 'HEAD', ref)),
        fastForward: fastForwardModeOf(await readConfigList(repository, repository.repositoryPath)),
        conflictingPaths: isMerged ? [] : await readConflictingPaths(repository, branchName)
    }
}

// Read after git merge --squash, which leaves HEAD where it was, so HEAD..branch is what was squashed.
export async function readSquashMessage(
    repository: GitRepository,
    branchName: string,
    style: SquashMessage
): Promise<{ summary: string; description: string }> {
    if (style === 'git') {
        const [gitFolder] = await readGitFolders(repository)
        return splitCommitMessage(await readFile(join(gitFolder, 'SQUASH_MSG'), 'utf8'))
    }
    const subjects = await readGitOutput(repository, [
        'log',
        '--no-show-signature',
        '--reverse',
        '--format=%s',
        `HEAD..${branchRef(branchName)}`
    ])
    return {
        summary: branchName,
        description: subjects
            .split('\n')
            .filter((subject) => subject !== '')
            .map((subject) => `- ${subject}`)
            .join('\n')
    }
}
