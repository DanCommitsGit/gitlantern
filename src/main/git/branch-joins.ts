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

interface BranchRef {
    ref: string
    isRemote: boolean
}

// A local branch wins over a remote branch of the same name, as in git.
async function readBranchRef(repository: GitRepository, branchName: string): Promise<BranchRef> {
    const local = `refs/heads/${branchName}`
    const localResult = await runGit({
        ...repository,
        gitArguments: ['show-ref', '--verify', '--quiet', local]
    })
    return localResult.exitCode === 0
        ? { ref: local, isRemote: false }
        : { ref: `refs/remotes/${branchName}`, isRemote: true }
}

async function isAncestor(repository: GitRepository, ancestor: string, descendant: string): Promise<boolean> {
    const result = await runGit({
        ...repository,
        gitArguments: ['merge-base', '--is-ancestor', ancestor, descendant]
    })
    return result.exitCode === 0
}

// When one branch moved a folder's files to several folders and none got the most, git can't tell where the other
// branch's new files in that folder go. It calls that a conflict in the folder and lists no file.
const UNCLEAR_FOLDER_RENAME = 'CONFLICT(directory rename unclear split)'

// `fields` is git merge-tree's messages, each a count of paths, those paths, the kind of message and its text.
function parseConflictingFolders(fields: string[]): string[] {
    const folders: string[] = []
    let index = 0
    while (index + 1 < fields.length) {
        const pathsEnd = index + 1 + Number(fields[index])
        // The first path is the folder that was renamed.
        if (fields[pathsEnd] === UNCLEAR_FOLDER_RENAME) folders.push(`${fields[index + 1]}/`)
        index = pathsEnd + 2
    }
    return folders
}

// git merge-tree exits with 0 for a clean merge and 1 for conflicts, and lists the conflicting files after the tree it
// wrote, then an empty field and its messages. Other exit codes, as for branches with no common history, mean it
// couldn't tell.
async function readConflictingPaths(repository: GitRepository, ref: string): Promise<string[] | null> {
    const result = await runGit({
        ...repository,
        gitArguments: ['merge-tree', '--write-tree', '-z', '--name-only', '--messages', 'HEAD', ref]
    })
    if (result.exitCode === 0) return []
    if (result.exitCode !== 1) return null
    const [, ...fields] = result.stdout.toString().split('\0')
    const filesEnd = fields.indexOf('')
    return [
        ...new Set([...fields.slice(0, filesEnd), ...parseConflictingFolders(fields.slice(filesEnd + 1))])
    ]
}

// The message git merge would write, from git fmt-merge-msg so merge.suppressDest and merge.log apply.
async function readMergeMessage(
    repository: GitRepository,
    branchName: string,
    { ref, isRemote }: BranchRef
): Promise<string> {
    const commitHash = (await readGitOutput(repository, ['rev-parse', '--verify', `${ref}^{commit}`])).trim()
    const kind = isRemote ? 'remote-tracking branch' : 'branch'
    const result = await runGit({
        ...repository,
        gitArguments: ['fmt-merge-msg'],
        stdin: `${commitHash}\t\t${kind} '${branchName}'\n`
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
    const branch = await readBranchRef(repository, branchName)
    const { ref } = branch
    const isMerged = await isAncestor(repository, ref, 'HEAD')
    return {
        message: await readMergeMessage(repository, branchName, branch),
        isMerged,
        canFastForward: !isMerged && (await isAncestor(repository, 'HEAD', ref)),
        fastForward: fastForwardModeOf(await readConfigList(repository, repository.repositoryPath)),
        conflictingPaths: isMerged ? [] : await readConflictingPaths(repository, ref)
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
    const { ref } = await readBranchRef(repository, branchName)
    const subjects = await readGitOutput(repository, [
        'log',
        '--no-show-signature',
        '--reverse',
        '--format=%s',
        `HEAD..${ref}`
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
