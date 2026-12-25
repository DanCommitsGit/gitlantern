// One sentence on what each everyday command would do.
import { isCleanDryRun, onlyUnstages, remoteName } from './command-loss'
import type { CommandSituation } from './command-situation'
import type { ExpandedCommand } from './expand-aliases'
import { hasOption, operandsOf } from './option-words'
import { isDryRunPush, readPushWords } from './push-words'

/** A sentence on whether Undo can bring back what the command takes, which `lost` names. */
type UndoNote = (lost: 'the stash' | 'the branch' | 'the tag' | 'them') => string

function explainPush(words: string[], situation: CommandSituation): string {
    const push = readPushWords(words)
    const remote = remoteName(push.remote ?? situation.pushRemote)
    if (isDryRunPush(words)) return `Shows what a push would send to ${remote}. Changes nothing.`
    if (push.overwrites) return `Replaces the branch on ${remote}. Commits only ${remote} has are lost there.`
    if (push.deletes !== null) return `Deletes ${push.deletes.join(', ') || 'branches'} on ${remote}.`
    return `Uploads your commits to ${remote}.`
}

function explainReset(words: string[], situation: CommandSituation, undoNote: UndoNote): string {
    if (hasOption(words, ['--hard'])) {
        const moves = operandsOf(words).some((word) => word !== 'HEAD')
        if (!situation.hasUncommittedChanges)
            return moves ? 'Moves the current branch.' : 'You have no uncommitted changes to discard.'
        const discards = moves ? 'Moves the current branch and discards' : 'Discards'
        return `${discards} your uncommitted changes. ${undoNote('them')}`
    }
    if (hasOption(words, ['--soft'])) return 'Moves the current branch and keeps all changes staged.'
    if (hasOption(words, ['--keep'])) return 'Moves the current branch and keeps uncommitted changes.'
    if (hasOption(words, ['--merge']))
        return 'Moves the current branch, discards staged changes and keeps unstaged ones.'
    if (words.includes('--') || hasOption(words, ['--patch'], 'p')) return 'Unstages changes.'
    const [target] = operandsOf(words)
    return target === undefined || target === 'HEAD'
        ? 'Unstages everything and keeps your files.'
        : 'Unstages the named files, or moves the current branch to a commit and keeps your files.'
}

function explainStash(words: string[], undoNote: UndoNote): string | null {
    const first = words[0]?.startsWith('-') ? 'push' : (words[0] ?? 'push')
    switch (first) {
        case 'push':
        case 'save':
            return 'Puts your uncommitted changes in a new stash.'
        case 'pop':
            return "Puts a stash's changes back and removes the stash."
        case 'apply':
            return "Puts a stash's changes back and keeps the stash."
        case 'drop':
            return `Deletes a stash. ${undoNote('the stash')}`
        case 'clear':
            return `Drops every stash. ${undoNote('them')}`
        case 'branch':
            return "Makes a branch and puts a stash's changes on it."
        default:
            return null
    }
}

function deletesBranch(words: string[]): boolean {
    return words.some((word) => /^-[^-]*[dD]/.test(word)) || hasOption(words, ['--delete'])
}

export function deletesRemoteTracking(words: string[]): boolean {
    return deletesBranch(words) && hasOption(words, ['--remotes'], 'r')
}

function explainBranch(words: string[], undoNote: UndoNote): string | null {
    if (deletesBranch(words)) {
        return deletesRemoteTracking(words)
            ? "Deletes a remote-tracking branch on this computer. Undo can't bring the branch back."
            : `Deletes a branch. ${undoNote('the branch')}`
    }
    if (hasOption(words, ['--move'], 'mM')) return 'Renames a branch.'
    if (hasOption(words, ['--copy'], 'cC')) return 'Copies a branch.'
    if (hasOption(words, ['--set-upstream-to'], 'u')) return 'Changes where the branch pulls from.'
    if (hasOption(words, ['--unset-upstream'])) return 'Stops the branch following a remote branch.'
    if (hasOption(words, ['--force'], 'f')) return 'Moves a branch to another commit.'
    return words.length > 0 && words.every((word) => !word.startsWith('-')) ? 'Makes a new branch.' : null
}

function explainCommit(words: string[]): string {
    if (hasOption(words, ['--amend'])) return 'Replaces the last commit with a new one.'
    // An a after m, F, C, c or t in a bundle is part of that option's value.
    if (words.some((word) => word === '--all' || /^-[^-mFCct]*a/.test(word)))
        return 'Commits every change to tracked files.'
    const paths = words.filter((word, index) => {
        const previous = words[index - 1] ?? ''
        const isValue =
            /^-[^-]*[mFCct]$/.test(previous) ||
            /^--(message|file|author|date|reuse-message|reedit-message|template|trailer|fixup|squash)$/.test(
                previous
            )
        return !isValue && !word.startsWith('-')
    })
    return paths.length > 0 ? 'Commits the changes to the named files.' : 'Commits the staged changes.'
}

function explainTag(words: string[], undoNote: UndoNote): string | null {
    if (hasOption(words, ['--delete'], 'd')) return `Deletes a tag. ${undoNote('the tag')}`
    if (hasOption(words, ['--verify'], 'v')) return null
    if (hasOption(words, ['--force'], 'f')) return 'Makes a tag, or moves it if the name is taken.'
    return operandsOf(words, ['-m', '-F', '-u']).length > 0 ? 'Makes a new tag.' : null
}

/** The sentence for a command that changes something, or null when GitLantern doesn't know it. */
export function explainChange(
    command: ExpandedCommand,
    situation: CommandSituation,
    undoNote: UndoNote
): string | null {
    const words = command.subcommandArguments
    const [first] = words
    const operation = command.subcommand
    if (['merge', 'rebase', 'cherry-pick', 'revert', 'am'].includes(operation ?? '')) {
        if (hasOption(words, ['--abort'])) return `Stops the ${operation} and puts your branch back.`
        if (hasOption(words, ['--continue'])) return `Continues the ${operation}.`
        if (hasOption(words, ['--skip'])) return `Skips this commit and continues the ${operation}.`
        if (hasOption(words, ['--quit'])) return `Forgets the ${operation} and keeps your files.`
    }
    switch (command.subcommand) {
        case 'add':
            return 'Stages changes for the next commit.'
        case 'commit':
            if (hasOption(words, ['--dry-run'])) return null
            return explainCommit(words)
        case 'push':
            return explainPush(words, situation)
        case 'pull':
            return 'Brings new commits from the remote into this branch.'
        case 'fetch':
            return 'Downloads new commits and changes none of your files.'
        case 'switch':
            if (hasOption(words, ['--force', '--discard-changes'], 'f'))
                return `Switches branch and discards your uncommitted changes. ${undoNote('them')}`
            return hasOption(words, ['--create', '--force-create', '--orphan'], 'cC')
                ? 'Makes a new branch and switches to it.'
                : 'Switches to another branch.'
        case 'checkout':
            if (hasOption(words, ['--force'], 'f') || words.includes('--') || words.includes('.'))
                return `Discards uncommitted changes to files. ${undoNote('them')}`
            if (hasOption(words, ['--orphan'], 'bB')) return 'Makes a new branch and switches to it.'
            return 'Switches to a branch or commit, or discards changes to the files you name.'
        case 'restore':
            return onlyUnstages(words)
                ? 'Unstages changes and keeps your files.'
                : `Discards uncommitted changes to files. ${undoNote('them')}`
        case 'merge':
            if (hasOption(words, ['--squash']))
                return 'Stages everything the other branch changed, for one commit on this branch.'
            return "Joins another branch's commits into this branch."
        case 'rebase':
            return 'Replays commits on top of another commit.'
        case 'cherry-pick':
            return 'Copies commits onto the current branch.'
        case 'revert':
            return 'Adds commits that undo earlier commits.'
        case 'reset':
            return explainReset(words, situation, undoNote)
        case 'stash':
            return explainStash(words, undoNote)
        case 'branch':
            return explainBranch(words, undoNote)
        case 'tag':
            return explainTag(words, undoNote)
        case 'clean':
            if (isCleanDryRun(words)) return 'Lists the files a clean would delete. Changes nothing.'
            if (hasOption(words, [], 'X')) return "Deletes ignored files. Undo can't bring them back."
            if (hasOption(words, [], 'x'))
                return "Deletes untracked and ignored files. Undo can't bring back ignored files."
            return `Deletes untracked files. ${undoNote('them')}`
        case 'rm':
            return hasOption(words, ['--cached'])
                ? 'Stops tracking files and keeps them on disk.'
                : `Deletes files and stages the deletion. ${undoNote('them')}`
        case 'mv':
            return 'Moves or renames files and stages the change.'
        case 'bisect':
            if (first === 'start') return 'Starts a search for the commit that caused a change.'
            if (first === 'reset') return 'Ends the bisect and switches back.'
            return first === 'good' || first === 'bad' || first === 'skip'
                ? 'Marks a commit and checks out the next one to test.'
                : null
        case 'worktree':
            return first === 'add' ? 'Makes another folder with its own branch checked out.' : null
        case 'submodule':
            return first === 'update'
                ? 'Checks out the commit this repository records for each submodule.'
                : null
        case 'gc':
            return 'Tidies the repository and can delete commits nothing points to.'
        case 'config':
            return "Changes git settings. Undo can't bring the old ones back."
        default:
            return null
    }
}
