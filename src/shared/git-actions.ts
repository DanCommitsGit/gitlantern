import { type CommitRequest, commitOptionDefinition } from './commit-options'
import { shortHashOf } from './short-hash'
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

export function stageFilesAction(paths: string[]): GitAction {
    return {
        typedArguments: ['add', ...paths],
        gitArguments: [LITERAL_PATHS, 'add', '--', ...paths]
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

export function abortOperationAction(kind: OperationKind): GitAction {
    return { typedArguments: [kind, '--abort'], gitArguments: [kind, '--abort'] }
}

// `git restore --staged` needs a commit to restore from, so a repository without one uses `git rm --cached`.
export function unstageFilesAction(paths: string[], hasCommits: boolean): GitAction {
    return hasCommits
        ? {
              typedArguments: ['restore', '--staged', ...paths],
              gitArguments: [LITERAL_PATHS, 'restore', '--staged', '--', ...paths]
          }
        : {
              typedArguments: ['rm', '--cached', ...paths],
              gitArguments: [LITERAL_PATHS, 'rm', '--cached', '--quiet', '--', ...paths]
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
        gitArguments: [LITERAL_PATHS, 'restore', '--', ...paths]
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

export const PULL_MODES = ['fast-forward-only', 'merge', 'rebase'] as const

export type PullMode = (typeof PULL_MODES)[number]

const PULL_OPTIONS: Record<PullMode, string> = {
    'fast-forward-only': '--ff-only',
    merge: '--no-rebase',
    rebase: '--rebase'
}

export function pullAction(mode: PullMode): GitAction {
    const gitArguments = ['pull', PULL_OPTIONS[mode]]
    return { typedArguments: gitArguments, gitArguments, contactsRemote: true }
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

// A local branch, or a remote branch such as "origin/fix" to switch to through a new local branch that tracks it.
export interface SwitchTarget {
    name: string
    isRemote: boolean
}

export function switchAction(target: SwitchTarget): GitAction {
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

// --include-untracked stashes every untracked file, not only the ones in the way.
export function stashAction(message: string, includeUntracked: boolean): GitAction {
    const gitArguments = [
        'stash',
        'push',
        ...(includeUntracked ? ['--include-untracked'] : []),
        '-m',
        message
    ]
    return { typedArguments: gitArguments, gitArguments }
}

export function popStashAction(): GitAction {
    return { typedArguments: ['stash', 'pop'], gitArguments: ['stash', 'pop'] }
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

function quoteForDisplay(argument: string): string {
    return /^[\w@%+=:,./-]+$/.test(argument) ? argument : `"${argument.replace(/(["\\$`])/g, '\\$1')}"`
}

// Quotes only the value of `--name=value`, as you'd type it.
function quoteArgumentForDisplay(argument: string): string {
    const flagWithValue = /^(--[\w-]+=)(.*)$/s.exec(argument)
    return flagWithValue === null
        ? quoteForDisplay(argument)
        : `${flagWithValue[1]}${quoteForDisplay(flagWithValue[2])}`
}

export function formatCommand(gitArguments: string[], environment: Record<string, string> = {}): string {
    return [
        ...Object.entries(environment).map(([name, value]) => `${name}=${quoteForDisplay(value)}`),
        'git',
        ...gitArguments.map(quoteArgumentForDisplay)
    ].join(' ')
}
