import { fullRefOf, shortRefOf } from './reflog-names'
import type { ReflogSource } from './reflog-types'
import { type CommitRequest, commitOptionDefinition } from './commit-options'
import type { DiffHunk, FileChange } from './repository-types'
import { shortHashOf } from './short-hash'
import { withoutUrlCredentials } from './url-credentials'
import type { OperationKind } from './repository-types'

// Used by the main process to run an action, and by the renderer to preview it.

export interface GitAction {
    typedArguments: string[]
    gitArguments: string[]
    stdin?: string
    // True when what runs is different enough from what you'd type to show both.
    differsFromTyped?: boolean
    // True when git talks to a remote, where it could stop to ask for a password.
    contactsRemote?: boolean
    // Variables set for git, shown before the command as you'd type them in a shell.
    environment?: Record<string, string>
}

const LITERAL_PATHS = '--literal-pathspecs'
export const PATHS_FROM_STDIN = ['--pathspec-from-file=-', '--pathspec-file-nul']

// The stdin for PATHS_FROM_STDIN. Unlike the command line, stdin has no length limit.
function pathsInput(paths: string[]): string {
    return paths.map((path) => `${path}\0`).join('')
}

export function stageFilesAction(paths: string[]): GitAction {
    return {
        typedArguments: ['add', ...paths],
        gitArguments: [LITERAL_PATHS, 'add', ...PATHS_FROM_STDIN],
        stdin: pathsInput(paths)
    }
}

export function stageAllAction(): GitAction {
    return { typedArguments: ['add', '--all'], gitArguments: ['add', '--all'] }
}

export type ConflictSide = 'ours' | 'theirs'

// Replaces a conflicted file with one side's whole version.
export function checkoutSideAction(side: ConflictSide, paths: string[]): GitAction {
    return {
        typedArguments: ['checkout', `--${side}`, ...paths],
        gitArguments: [LITERAL_PATHS, 'checkout', `--${side}`, '--', ...paths]
    }
}

export function removeFilesAction(paths: string[]): GitAction {
    return {
        typedArguments: ['rm', ...paths],
        gitArguments: [LITERAL_PATHS, 'rm', '--quiet', '--', ...paths]
    }
}

// GIT_EDITOR=true keeps the message already written to the git folder instead of opening an editor.
export function continueOperationAction(kind: OperationKind): GitAction {
    return {
        typedArguments: [kind, '--continue'],
        gitArguments: [kind, '--continue'],
        environment: { GIT_EDITOR: 'true' }
    }
}

// An amend that would only remake the same commit is left out.
export function isAmendNeeded(request: CommitRequest, stagedCount: number): boolean {
    return stagedCount > 0 || !request.keepMessage || request.options.length > 0
}

export function amendAndContinueActions(request: CommitRequest, stagedCount: number): GitAction[] {
    const amend = isAmendNeeded(request, stagedCount) ? [commitAction(request)] : []
    return [...amend, continueOperationAction('rebase')]
}

export function skipOperationAction(): GitAction {
    return {
        typedArguments: ['rebase', '--skip'],
        gitArguments: ['rebase', '--skip'],
        environment: { GIT_EDITOR: 'true' }
    }
}

// `word` is one of the bisect's terms, `skip` or `reset`.
export function bisectAction(word: string): GitAction {
    return { typedArguments: ['bisect', word], gitArguments: ['bisect', word] }
}

export function abortOperationAction(kind: OperationKind): GitAction {
    return { typedArguments: [kind, '--abort'], gitArguments: [kind, '--abort'] }
}

// `git restore --staged` needs a commit to restore from, so a repository without one uses `git rm --cached`.
export function unstageFilesAction(paths: string[], hasCommits: boolean): GitAction {
    return hasCommits
        ? {
              typedArguments: ['restore', '--staged', ...paths],
              gitArguments: [LITERAL_PATHS, 'restore', '--staged', ...PATHS_FROM_STDIN],
              stdin: pathsInput(paths)
          }
        : {
              typedArguments: ['rm', '--cached', ...paths],
              gitArguments: [LITERAL_PATHS, 'rm', '--cached', '--quiet', ...PATHS_FROM_STDIN],
              stdin: pathsInput(paths)
          }
}

export function unstageAllAction(hasCommits: boolean): GitAction {
    return hasCommits
        ? {
              typedArguments: ['restore', '--staged', '.'],
              gitArguments: ['restore', '--staged', '.']
          }
        : {
              typedArguments: ['rm', '--cached', '-r', '.'],
              gitArguments: ['rm', '--cached', '-r', '--quiet', '.']
          }
}

// Without --staged, git restores the files from the staging area, so staged changes stay.
export function restoreFilesAction(paths: string[]): GitAction {
    return {
        typedArguments: ['restore', ...paths],
        gitArguments: [LITERAL_PATHS, 'restore', ...PATHS_FROM_STDIN],
        stdin: pathsInput(paths)
    }
}

/** stage applies a patch from the unstaged diff to the staging area, unstage takes a patch from the staged diff back
 * out of it, and restore takes a patch from the unstaged diff back out of the working tree. stash moves a patch from the
 * unstaged diff into a new stash, and stash-staged does that with a patch from the staged diff. */
export type PatchOperation = 'stage' | 'unstage' | 'restore' | 'stash' | 'stash-staged'

export const PATCH_OPERATIONS: readonly PatchOperation[] = [
    'stage',
    'unstage',
    'restore',
    'stash',
    'stash-staged'
]

// The operations that are one `git apply`.
export type ApplyOperation = Exclude<PatchOperation, 'stash' | 'stash-staged'>

export interface PatchRequest {
    change: FileChange
    operation: PatchOperation
    // The hunk as the diff showed it, so a file that changed since is refused instead of patched in the wrong place.
    hunk: DiffHunk
    // Indexes into hunk.lines, or null for the whole hunk.
    pickedLineIndexes: number[] | null
}

const APPLY_OPTIONS: Record<ApplyOperation, string[]> = {
    stage: ['--cached'],
    unstage: ['--cached', '-R'],
    restore: ['-R']
}

// The patch goes through stdin. --whitespace=nowarn keeps an apply.whitespace setting from refusing or changing lines.
export function applyPatchAction(operation: ApplyOperation, patch: string): GitAction {
    return {
        typedArguments: ['apply', ...APPLY_OPTIONS[operation]],
        gitArguments: ['apply', ...APPLY_OPTIONS[operation], '--whitespace=nowarn', '-'],
        stdin: patch,
        differsFromTyped: true
    }
}

// The commits that changed one file, newest first, following it back through renames. Without `startHash` they are the
// commits on the current branch.
export function fileLogAction(path: string, startHash: string | null): GitAction {
    const start = startHash === null ? [] : [startHash]
    return {
        typedArguments: ['log', '--follow', ...start.map(shortHashOf), '--', path],
        gitArguments: [LITERAL_PATHS, 'log', '--follow', ...start, '--', path]
    }
}

// The commit that last changed each line of the file: the file on disk without `commitHash`, otherwise its version in
// that commit, or with `fromParent` in the commit's first parent.
export function blameAction(path: string, commitHash: string | null, fromParent: boolean): GitAction {
    const revision = (hash: string): string => `${hash}${fromParent ? '^' : ''}`
    const start = commitHash === null ? [] : [commitHash]
    return {
        typedArguments: ['blame', ...start.map((hash) => revision(shortHashOf(hash))), '--', path],
        gitArguments: ['blame', '--porcelain', ...start.map(revision), '--', path]
    }
}

// With `fromParent`, reads the file from the commit's first parent, as for a file the commit deletes.
export function showFileVersionAction(commitHash: string, path: string, fromParent: boolean): GitAction {
    const parent = fromParent ? '^' : ''
    return {
        typedArguments: ['show', `${shortHashOf(commitHash)}${parent}:${path}`],
        gitArguments: ['show', '--no-textconv', `${commitHash}${parent}:${path}`]
    }
}

export function commitAction(request: CommitRequest): GitAction {
    const optionArguments: string[] = []
    const environment: Record<string, string> = {}
    for (const option of request.options) {
        const definition = commitOptionDefinition(option.name)
        if (definition?.environment) environment[option.name] = option.value ?? ''
        else if (definition?.trailer) optionArguments.push(`--trailer=${option.name}: ${option.value ?? ''}`)
        else optionArguments.push(option.value === undefined ? option.name : `${option.name}=${option.value}`)
    }
    const leadingArguments = ['commit', ...(request.amend ? ['--amend'] : []), ...optionArguments]
    const shared = Object.keys(environment).length === 0 ? {} : { environment }

    if (request.fixup !== undefined) {
        const { kind, commitHash } = request.fixup
        const trimmedDescription = kind === 'squash' ? request.description.trim() : ''
        const messageArguments = trimmedDescription === '' ? ['--no-edit'] : ['-m', trimmedDescription]
        return {
            typedArguments: [
                ...leadingArguments,
                `--${kind}=${shortHashOf(commitHash)}`,
                ...messageArguments
            ],
            gitArguments: [...leadingArguments, `--${kind}=${commitHash}`, ...messageArguments],
            differsFromTyped: true,
            ...shared
        }
    }

    if (request.amend && request.keepMessage) {
        const gitArguments = [...leadingArguments, '--no-edit']
        return { typedArguments: gitArguments, gitArguments, ...shared }
    }

    const trimmedDescription = request.description.trim()
    return {
        typedArguments: [
            ...leadingArguments,
            '-m',
            request.summary,
            ...(trimmedDescription === '' ? [] : ['-m', trimmedDescription])
        ],
        gitArguments: [...leadingArguments, '-F', '-'],
        stdin: commitMessageText(request.summary, request.description),
        differsFromTyped: true,
        ...shared
    }
}

/** A commit message as git stores it: the summary, then the description after a blank line when there is one. */
export function commitMessageText(summary: string, description: string): string {
    const trimmedDescription = description.trim()
    return trimmedDescription === '' ? `${summary}\n` : `${summary}\n\n${trimmedDescription}\n`
}

export function fetchAction(): GitAction {
    return {
        typedArguments: ['fetch', '--all'],
        gitArguments: ['fetch', '--all'],
        contactsRemote: true
    }
}

export function fetchRemoteAction(remote: string): GitAction {
    return {
        typedArguments: ['fetch', remote],
        gitArguments: ['fetch', '--', remote],
        contactsRemote: true
    }
}

// Only saves the remote in the repository's config; git doesn't contact it until a fetch or push.
export function addRemoteAction(remote: string, url: string): GitAction {
    return {
        typedArguments: ['remote', 'add', remote, url],
        gitArguments: ['remote', 'add', '--', remote, url]
    }
}

export function removeRemoteAction(remote: string): GitAction {
    return { typedArguments: ['remote', 'remove', remote], gitArguments: ['remote', 'remove', '--', remote] }
}

/** The commands that give `remote` a new name and URL, leaving out each one that wouldn't change anything. */
export function editRemoteActions(
    remote: { name: string; url: string },
    newName: string,
    newUrl: string
): GitAction[] {
    return [
        ...(newName === remote.name
            ? []
            : [
                  {
                      typedArguments: ['remote', 'rename', remote.name, newName],
                      gitArguments: ['remote', 'rename', '--', remote.name, newName]
                  }
              ]),
        ...(newUrl === remote.url
            ? []
            : [
                  {
                      typedArguments: ['remote', 'set-url', newName, newUrl],
                      gitArguments: ['remote', 'set-url', '--', newName, newUrl]
                  }
              ])
    ]
}

export const PULL_MODES = ['merge', 'rebase'] as const

export type PullMode = (typeof PULL_MODES)[number]

// --ff lets a merge go ahead when pull.ff or merge.ff is "only".
const PULL_OPTIONS: Record<PullMode, string[]> = {
    merge: ['--no-rebase', '--ff'],
    rebase: ['--rebase']
}

function pullOptions(mode: PullMode | null): string[] {
    return mode === null ? [] : PULL_OPTIONS[mode]
}

// A null mode is a plain pull, which git's own settings decide.
export function pullAction(mode: PullMode | null): GitAction {
    const gitArguments = ['pull', ...pullOptions(mode)]
    return { typedArguments: gitArguments, gitArguments, contactsRemote: true }
}

// Pulls the branch of the same name from one remote and leaves the branch's upstream as it is.
export function pullFromRemoteAction(mode: PullMode | null, target: PublishTarget): GitAction {
    return {
        typedArguments: ['pull', ...pullOptions(mode), target.remote, target.branchName],
        gitArguments: ['pull', ...pullOptions(mode), '--', target.remote, target.branchName],
        contactsRemote: true
    }
}

// Ways to bring another local branch into the current one.
export const BRANCH_JOINS = ['merge', 'squash', 'rebase'] as const

export type BranchJoin = (typeof BRANCH_JOINS)[number]

// Whether a merge may fast-forward, must not, or has to: --ff, --no-ff and --ff-only.
export const FAST_FORWARD_MODES = ['allowed', 'never', 'only'] as const

export type FastForwardMode = (typeof FAST_FORWARD_MODES)[number]

const FAST_FORWARD_OPTIONS: Record<FastForwardMode, string> = {
    allowed: '--ff',
    never: '--no-ff',
    only: '--ff-only'
}

export type BranchJoinRequest =
    // message is null when the merge will fast-forward, which makes no merge commit.
    | { join: 'merge'; branchName: string; fastForward: FastForwardMode; message: string | null }
    | { join: 'squash'; branchName: string }
    | { join: 'rebase'; branchName: string }

// -m keeps git from opening an editor; git merge has no way to read the message from stdin. A fast-forward option is
// always passed so a merge.ff config can't override the choice, or make git refuse --squash.
export function branchJoinAction(request: BranchJoinRequest): GitAction {
    const options =
        request.join === 'merge'
            ? [
                  FAST_FORWARD_OPTIONS[request.fastForward],
                  ...(request.message === null ? [] : ['-m', request.message])
              ]
            : request.join === 'squash'
              ? ['--squash', '--ff']
              : []
    const command = request.join === 'rebase' ? 'rebase' : 'merge'
    return {
        typedArguments: [command, ...options, request.branchName],
        gitArguments: [command, ...options, '--end-of-options', request.branchName]
    }
}

// A stopped squash leaves no MERGE_HEAD, so git merge --abort refuses it; git reset --merge undoes it instead.
export function abortBranchJoinAction(join: BranchJoin): GitAction {
    if (join !== 'squash') return abortOperationAction(join)
    const gitArguments = ['reset', '--merge']
    return { typedArguments: gitArguments, gitArguments }
}

export interface PublishTarget {
    remote: string
    branchName: string
}

// Without a target, the branch already has an upstream to push to. --follow-tags also sends the annotated tags on the
// commits being pushed.
export function pushAction(publishTarget: PublishTarget | null): GitAction {
    return publishTarget === null
        ? {
              typedArguments: ['push', '--follow-tags'],
              gitArguments: ['push', '--follow-tags'],
              contactsRemote: true
          }
        : {
              typedArguments: ['push', '--follow-tags', '-u', publishTarget.remote, publishTarget.branchName],
              gitArguments: [
                  'push',
                  '--follow-tags',
                  '-u',
                  '--',
                  publishTarget.remote,
                  publishTarget.branchName
              ],
              contactsRemote: true
          }
}

// Pushes the branch to one remote and leaves the branch's upstream as it is.
export function pushToRemoteAction(target: PublishTarget): GitAction {
    return {
        typedArguments: ['push', '--follow-tags', target.remote, target.branchName],
        gitArguments: ['push', '--follow-tags', '--', target.remote, target.branchName],
        contactsRemote: true
    }
}

// Writes one value to the repository's config, such as branch.<name>.pushRemote.
export function setConfigAction(settingName: string, value: string): GitAction {
    return {
        typedArguments: ['config', settingName, value],
        gitArguments: ['config', '--', settingName, value]
    }
}

// Fails when the setting isn't there.
export function unsetConfigAction(settingName: string): GitAction {
    return {
        typedArguments: ['config', '--unset', settingName],
        gitArguments: ['config', '--unset', '--', settingName]
    }
}

// Makes the branch pull from `upstream`, such as origin/main.
export function setUpstreamAction(branchName: string, upstream: string): GitAction {
    return {
        typedArguments: ['branch', `--set-upstream-to=${upstream}`, branchName],
        gitArguments: ['branch', `--set-upstream-to=${upstream}`, '--end-of-options', branchName]
    }
}

export interface TagRequest {
    name: string
    commitHash: string
    // The message of an annotated tag, or null for a lightweight tag.
    message: string | null
}

// An annotated tag's message goes through stdin, so git never opens an editor for it.
export function createTagAction(request: TagRequest): GitAction {
    const shortHash = shortHashOf(request.commitHash)
    if (request.message === null) {
        return {
            typedArguments: ['tag', request.name, shortHash],
            gitArguments: ['tag', '--end-of-options', request.name, request.commitHash]
        }
    }
    return {
        typedArguments: ['tag', '-a', request.name, '-m', request.message, shortHash],
        gitArguments: ['tag', '-a', '-F', '-', '--end-of-options', request.name, request.commitHash],
        stdin: `${request.message}\n`,
        differsFromTyped: true
    }
}

export function deleteTagAction(tagName: string): GitAction {
    return {
        typedArguments: ['tag', '-d', tagName],
        gitArguments: ['tag', '-d', '--end-of-options', tagName]
    }
}

// The full ref keeps git from picking a branch with the same name as the tag.
export function pushTagAction(remote: string, tagName: string): GitAction {
    return {
        typedArguments: ['push', remote, 'tag', tagName],
        gitArguments: ['push', '--', remote, `refs/tags/${tagName}:refs/tags/${tagName}`],
        differsFromTyped: true,
        contactsRemote: true
    }
}

export function deleteRemoteTagAction(remote: string, tagName: string): GitAction {
    return {
        typedArguments: ['push', '--delete', remote, `refs/tags/${tagName}`],
        gitArguments: ['push', '--delete', '--', remote, `refs/tags/${tagName}`],
        contactsRemote: true
    }
}

// What to switch to: a local branch, a remote branch such as "origin/fix" (switched to through a new local branch that tracks it), or a commit.
export interface SwitchTarget {
    name: string
    isRemote: boolean
    // True when name is a commit hash. The switch leaves HEAD detached.
    isCommit?: boolean
}

export function switchTargetLabel(target: SwitchTarget): string {
    return target.isCommit ? shortHashOf(target.name) : target.name
}

export function switchAction(target: SwitchTarget): GitAction {
    if (target.isCommit) {
        return {
            typedArguments: ['switch', '--detach', shortHashOf(target.name)],
            gitArguments: ['switch', '--detach', '--end-of-options', target.name],
            differsFromTyped: true
        }
    }
    const typedArguments = target.isRemote ? ['switch', '--track', target.name] : ['switch', target.name]
    return {
        typedArguments,
        gitArguments: [...typedArguments.slice(0, -1), '--end-of-options', target.name]
    }
}

// The branch name is the value of -c, so --end-of-options can't precede the branch name. Names starting with "-" are
// rejected by IPC validation and by git.
export function createBranchAction(branchName: string): GitAction {
    const gitArguments = ['switch', '-c', branchName]
    return { typedArguments: gitArguments, gitArguments }
}

export function renameBranchAction(branchName: string, newName: string): GitAction {
    return {
        typedArguments: ['branch', '-m', branchName, newName],
        gitArguments: ['branch', '-m', '--end-of-options', branchName, newName]
    }
}

// -D deletes a branch that isn't merged.
export function deleteBranchAction(branchName: string, force: boolean): GitAction {
    const flag = force ? '-D' : '-d'
    return {
        typedArguments: ['branch', flag, branchName],
        gitArguments: ['branch', flag, '--end-of-options', branchName]
    }
}

// The full ref keeps git from picking a tag with the same name as the branch.
export function deleteRemoteBranchAction(remote: string, branchName: string): GitAction {
    return {
        typedArguments: ['push', '--delete', remote, branchName],
        gitArguments: ['push', '--delete', '--', remote, `refs/heads/${branchName}`],
        differsFromTyped: true,
        contactsRemote: true
    }
}

// The full ref keeps git from using a tag named like startBranchName.
export function createBranchFromAction(branchName: string, startBranchName: string): GitAction {
    return {
        typedArguments: ['branch', branchName, startBranchName],
        gitArguments: ['branch', '--end-of-options', branchName, `refs/heads/${startBranchName}`],
        differsFromTyped: true
    }
}

export interface BranchAtRequest {
    name: string
    commitHash: string
    // True runs `git switch -c`, which also checks out the new branch. False runs `git branch`, which only creates it.
    switchToBranch: boolean
}

// With switchToBranch, the name is the value of -c, so --end-of-options goes after the name and before the commit.
export function createBranchAtAction(request: BranchAtRequest): GitAction {
    const shortHash = shortHashOf(request.commitHash)
    return request.switchToBranch
        ? {
              typedArguments: ['switch', '-c', request.name, shortHash],
              gitArguments: ['switch', '-c', request.name, '--end-of-options', request.commitHash],
              differsFromTyped: true
          }
        : {
              typedArguments: ['branch', request.name, shortHash],
              gitArguments: ['branch', '--end-of-options', request.name, request.commitHash],
              differsFromTyped: true
          }
}

// The commands that apply one commit's changes again: cherry-pick and revert.
export const COMMIT_REPLAYS = ['cherry-pick', 'revert'] as const

export type CommitReplay = (typeof COMMIT_REPLAYS)[number]

// --no-edit keeps git from opening an editor for the message of a revert.
export function commitReplayAction(replay: CommitReplay, commitHash: string): GitAction {
    const options = replay === 'revert' ? ['--no-edit'] : []
    return {
        typedArguments: [replay, ...options, shortHashOf(commitHash)],
        gitArguments: [replay, ...options, '--end-of-options', commitHash],
        differsFromTyped: true
    }
}

// Undoes the last commit and keeps its changes staged.
export function softResetLastCommitAction(): GitAction {
    const gitArguments = ['reset', '--soft', 'HEAD~1']
    return { typedArguments: gitArguments, gitArguments }
}

// -N keeps the commit's new files tracked, so git refuses to continue a rebase while one is uncommitted.
export function splitCommitAction(): GitAction {
    const gitArguments = ['reset', '-N', 'HEAD~1']
    return { typedArguments: gitArguments, gitArguments }
}

/** Puts the names of these files in the index without their contents. --force also adds files .gitignore matches. */
export function trackNamesAction(paths: string[]): GitAction {
    return {
        typedArguments: ['add', '--intent-to-add', '--force', '--', ...paths],
        gitArguments: [LITERAL_PATHS, 'add', '--intent-to-add', '--force', ...PATHS_FROM_STDIN],
        stdin: pathsInput(paths)
    }
}

export const RESET_MODES = ['keep', 'soft', 'mixed', 'hard'] as const

export type ResetMode = (typeof RESET_MODES)[number]

export interface ResetRequest {
    mode: ResetMode
    commitHash: string
}

// Moves the current branch to the commit. The trailing -- keeps the commit from being read as a path.
export function resetAction(request: ResetRequest): GitAction {
    return {
        typedArguments: ['reset', `--${request.mode}`, shortHashOf(request.commitHash)],
        gitArguments: ['reset', `--${request.mode}`, request.commitHash, '--'],
        differsFromTyped: true
    }
}

export interface StashActionOptions {
    // Takes ignored and untracked files (`--all`).
    includeIgnored?: boolean
    // Leaves staged changes in the files and the index, as well as saving them.
    keepStaged?: boolean
    // Saves and removes only the staged changes. Git ignores paths with this, so never pass both.
    stagedOnly?: boolean
    paths?: string[]
}

// An empty message leaves git to write its own.
export function stashAction(
    message: string,
    includeUntracked: boolean,
    { includeIgnored, keepStaged, stagedOnly, paths }: StashActionOptions = {}
): GitAction {
    const stashArguments = [
        'stash',
        'push',
        ...(stagedOnly ? ['--staged'] : []),
        ...(keepStaged ? ['--keep-index'] : []),
        ...(includeIgnored ? ['--all'] : includeUntracked ? ['--include-untracked'] : []),
        ...(message === '' ? [] : ['-m', message])
    ]
    if (paths === undefined) return { typedArguments: stashArguments, gitArguments: stashArguments }
    return {
        typedArguments: [...stashArguments, '--', ...paths],
        // The paths go through stdin, so a long list never runs past the command line's length limit.
        gitArguments: [LITERAL_PATHS, ...stashArguments, ...PATHS_FROM_STDIN],
        stdin: pathsInput(paths)
    }
}

/** Puts these paths in the index back to how HEAD has them, without touching the files. */
export function unstageFromHeadAction(paths: string[]): GitAction {
    return {
        typedArguments: ['restore', '--staged', '--source=HEAD', '--', ...paths],
        gitArguments: [LITERAL_PATHS, 'restore', '--staged', '--source=HEAD', ...PATHS_FROM_STDIN],
        stdin: pathsInput(paths)
    }
}

/** The command you'd type to stash part of a file, where git asks about each hunk. */
export function stashPatchAction(paths: string[]): GitAction {
    const gitArguments = ['stash', 'push', '--patch', ...(paths.length > 0 ? ['--', ...paths] : [])]
    return { typedArguments: gitArguments, gitArguments }
}

export function storeStashAction(hash: string, message: string): GitAction {
    return {
        typedArguments: ['stash', 'store', '-m', message, shortHashOf(hash)],
        gitArguments: ['stash', 'store', '-m', message, hash],
        differsFromTyped: true
    }
}

export function deleteReflogEntriesAction(source: ReflogSource, positions: readonly number[]): GitAction {
    // Highest first, because deleting an entry renumbers the entries older than it.
    const descending = positions.toSorted((first, second) => second - first)
    const argumentsFor = (ref: string): string[] => [
        'reflog',
        'delete',
        ...descending.map((position) => `${ref}@{${position}}`)
    ]
    return {
        typedArguments: argumentsFor(shortRefOf(source)),
        gitArguments: argumentsFor(fullRefOf(source)),
        differsFromTyped: source.kind !== 'head'
    }
}

// How git names the stash at `index` in `git stash list`.
export function stashNameOf(index: number): string {
    return `stash@{${index}}`
}

// Without an index, pops the newest stash.
// `restagesStaged` stages again what was staged when the stash was made, and git refuses if that conflicts.
export function popStashAction(index?: number, restagesStaged = false): GitAction {
    const name = index === undefined ? [] : [stashNameOf(index)]
    const gitArguments = ['stash', 'pop', ...(restagesStaged ? ['--index'] : []), ...name]
    return { typedArguments: gitArguments, gitArguments }
}

export function applyStashAction(index: number, restagesStaged = false): GitAction {
    const gitArguments = ['stash', 'apply', ...(restagesStaged ? ['--index'] : []), stashNameOf(index)]
    return { typedArguments: gitArguments, gitArguments }
}

export function dropStashAction(index: number): GitAction {
    const gitArguments = ['stash', 'drop', stashNameOf(index)]
    return { typedArguments: gitArguments, gitArguments }
}

export function dropAllStashesAction(): GitAction {
    const gitArguments = ['stash', 'clear']
    return { typedArguments: gitArguments, gitArguments }
}

// Makes one working tree file match the stash. An untracked file is in the stash's third parent.
export function restoreFromStashAction(index: number, change: FileChange): GitAction {
    const source = `--source=${stashNameOf(index)}${change.status === '?' ? '^3' : ''}`
    return {
        typedArguments: ['restore', source, change.path],
        gitArguments: [LITERAL_PATHS, 'restore', source, '--', change.path]
    }
}

// Switches to the new branch and applies the stash there. Git drops the stash only if that succeeds.
export function branchFromStashAction(branchName: string, index: number): GitAction {
    const gitArguments = ['stash', 'branch', branchName, stashNameOf(index)]
    return { typedArguments: gitArguments, gitArguments }
}

// Replaces the upstream branch with this one. --force-with-lease refuses when the upstream moved since the last fetch,
// and --force-if-includes also refuses when the fetched upstream was never part of this branch. Naming the target keeps
// push.default=matching or a configured push refspec from force-pushing other branches too.
export function forcePushAction(upstream: PublishTarget, checkIncludes: boolean): GitAction {
    const options = ['--force-with-lease', ...(checkIncludes ? ['--force-if-includes'] : [])]
    const refspec = `HEAD:refs/heads/${upstream.branchName}`
    return {
        typedArguments: ['push', ...options, upstream.remote, `HEAD:${upstream.branchName}`],
        gitArguments: ['push', ...options, '--', upstream.remote, refspec],
        contactsRemote: true
    }
}

// --progress makes git report progress when its output isn't a terminal.
export function cloneAction(url: string, destination: string): GitAction {
    return {
        typedArguments: ['clone', url, destination],
        gitArguments: ['clone', '--progress', '--', url, destination],
        contactsRemote: true
    }
}

export function initAction(): GitAction {
    return { typedArguments: ['init'], gitArguments: ['init'] }
}

export function saveIdentityActions(name: string, email: string): GitAction[] {
    return [
        {
            typedArguments: ['config', '--global', 'user.name', name],
            gitArguments: ['config', '--global', '--', 'user.name', name]
        },
        {
            typedArguments: ['config', '--global', 'user.email', email],
            gitArguments: ['config', '--global', '--', 'user.email', email]
        }
    ]
}

export function quoteForDisplay(argument: string): string {
    return /^[\w@%+=:,./-][\w@%+=:,./~-]*$/.test(argument)
        ? argument
        : `"${argument.replace(/(["\\$`])/g, '\\$1')}"`
}

// Quotes only the value of `--name=value`, as you'd type it.
function quoteArgumentForDisplay(argument: string): string {
    const flagWithValue = /^(--[\w-]+=)(.*)$/s.exec(argument)
    return flagWithValue === null
        ? quoteForDisplay(argument)
        : `${flagWithValue[1]}${quoteForDisplay(flagWithValue[2])}`
}

// Hides credentials written into a URL, so a token never shows on screen or in the command history.
export function formatCommand(gitArguments: string[], environment: Record<string, string> = {}): string {
    return withoutUrlCredentials(
        [
            ...Object.entries(environment).map(([name, value]) => `${name}=${quoteForDisplay(value)}`),
            'git',
            ...gitArguments.map(quoteArgumentForDisplay)
        ].join(' ')
    )
}
