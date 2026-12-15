import type { GitAction } from '../../shared/git-actions'
import { shortHashOf } from '../../shared/short-hash'
import type { UndoDirection } from '../../shared/undo'

// Without `-m`, git records the move in the reflog with an empty message.
function reflogMessage(direction: UndoDirection, from: string | null, to: string): string[] {
    return ['-m', `${direction}: moving ${from === null ? '' : `from ${from} `}to ${to}`]
}

// The paths go through stdin, so a long list never runs past the command line's length limit.
function restoreAction(tree: string, where: '--worktree' | '--staged', paths: string[]): GitAction {
    return {
        typedArguments: ['restore', `--source=${shortHashOf(tree)}`, where, '--', ...paths],
        gitArguments: [
            '--literal-pathspecs',
            'restore',
            `--source=${tree}`,
            where,
            '--pathspec-from-file=-',
            '--pathspec-file-nul'
        ],
        stdin: paths.map((path) => `${path}\0`).join(''),
        differsFromTyped: true
    }
}

/** Makes the files at `paths` match `tree`, deleting the tracked ones that `tree` doesn't have. */
export function restoreFilesFromAction(tree: string, paths: string[]): GitAction {
    return restoreAction(tree, '--worktree', paths)
}

/** Makes the staged versions of `paths` match `tree`, unstaging the ones that `tree` doesn't have. */
export function restoreStagedFromAction(tree: string, paths: string[]): GitAction {
    return restoreAction(tree, '--staged', paths)
}

export function deleteUntrackedAction(paths: string[]): GitAction {
    return {
        typedArguments: ['clean', '-f', '--', ...paths],
        gitArguments: ['--literal-pathspecs', 'clean', '-f', '-q', '--', ...paths]
    }
}

// The message is the one `git stash list` showed, so the stash reads the same once it's back.
export function storeStashAction(hash: string, message: string): GitAction {
    return {
        typedArguments: ['stash', 'store', '-m', message, shortHashOf(hash)],
        gitArguments: ['stash', 'store', '-m', message, hash],
        differsFromTyped: true
    }
}

// `from` names the branch or commit HEAD leaves, for the reflog; null when it isn't known.
export function pointHeadAtBranchAction(
    direction: UndoDirection,
    from: string | null,
    branchRef: string
): GitAction {
    return {
        typedArguments: ['symbolic-ref', 'HEAD', branchRef],
        gitArguments: [
            'symbolic-ref',
            ...reflogMessage(direction, from, branchRef.replace(/^refs\/heads\//, '')),
            'HEAD',
            branchRef
        ],
        differsFromTyped: true
    }
}

export function detachHeadAtAction(
    direction: UndoDirection,
    from: string | null,
    commitHash: string
): GitAction {
    return {
        typedArguments: ['update-ref', '--no-deref', 'HEAD', shortHashOf(commitHash)],
        gitArguments: [
            'update-ref',
            ...reflogMessage(direction, from, shortHashOf(commitHash)),
            '--no-deref',
            'HEAD',
            commitHash
        ],
        differsFromTyped: true
    }
}

// For the branch HEAD points to when it has no commits before or after, where git reset can't run.
export function setRefAction(direction: UndoDirection, ref: string, hash: string | null): GitAction {
    return hash === null
        ? { typedArguments: ['update-ref', '-d', ref], gitArguments: ['update-ref', '-d', ref] }
        : {
              typedArguments: ['update-ref', ref, shortHashOf(hash)],
              gitArguments: ['update-ref', ...reflogMessage(direction, null, shortHashOf(hash)), ref, hash],
              differsFromTyped: true
          }
}

export function forceBranchAction(branchName: string, commitHash: string): GitAction {
    return {
        typedArguments: ['branch', '-f', branchName, shortHashOf(commitHash)],
        gitArguments: ['branch', '-f', '--end-of-options', branchName, commitHash],
        differsFromTyped: true
    }
}

export function setUpstreamAction(branchName: string, upstream: string): GitAction {
    return {
        typedArguments: ['branch', `--set-upstream-to=${upstream}`, branchName],
        gitArguments: ['branch', `--set-upstream-to=${upstream}`, '--end-of-options', branchName]
    }
}

// Points the tag at the object it had, which for an annotated tag is the tag object itself.
export function forceTagAction(tagName: string, objectHash: string): GitAction {
    return {
        typedArguments: ['tag', '-f', tagName, shortHashOf(objectHash)],
        gitArguments: ['tag', '-f', '--end-of-options', tagName, objectHash],
        differsFromTyped: true
    }
}
