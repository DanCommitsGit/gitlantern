// What a command can lose that Undo can't bring back.
import { withoutUrlCredentials } from '../url-credentials'
import type { CommandQuestion } from './command-question'
import { actsElsewhere, whenUndoIsOff, type CommandSituation } from './command-situation'
import type { ExpandedCommand } from './expand-aliases'
import { hasOption, isLongOption, operandsOf, optionsOf } from './option-words'
import { isDryRunPush, readPushWords } from './push-words'

function question(title: string, detail: string, confirmLabel: string): CommandQuestion {
    return { title, detail, confirmLabel }
}

// An address is shown without its password.
export function remoteName(remote: string | null): string {
    if (remote === null) return 'the remote'
    return /[/\\:]/.test(remote) ? withoutUrlCredentials(remote) : remote
}

function pushLoss(words: string[], situation: CommandSituation): CommandQuestion | null {
    if (isDryRunPush(words)) return null
    const push = readPushWords(words)
    const remote = remoteName(push.remote ?? situation.pushRemote)
    if (push.overwrites) {
        return question(
            `Force push to ${remote}?`,
            "Commits that only the remote has can be lost there. Undo can't bring them back.",
            'Force push'
        )
    }
    if (push.deletes === null) return null
    const names = push.deletes.join(', ') || 'branches'
    return question(
        `Delete ${names} on ${remote}?`,
        "Undo can't bring back what a push deletes on the remote.",
        'Delete'
    )
}

export function isCleanDryRun(allWords: string[]): boolean {
    const words = optionsOf(allWords, (word) => word === '-e' || word === '--exclude')
    // In -fden or -e -n, the n can be the pattern that -e takes.
    if (words.some((word) => /^-[^-]*e/.test(word) || word.startsWith('--e') || word.startsWith('--no-d')))
        return false
    return words.some((word) => word === '--dry-run' || /^-[dfxXqi]*n[dfxXnqi]*$/.test(word))
}

/** True when a restore only takes changes out of the index. Matched strictly, as `-sSTART` holds an S. */
export function onlyUnstages(words: string[]): boolean {
    const options = optionsOf(words, (word) => word === '-s' || word === '--source')
    return (
        options.some((option) => option === '--staged' || /^-[pqS]*S[pqS]*$/.test(option)) &&
        !hasOption(options, ['--worktree'], 'W')
    )
}

/** Losses that stay losses even when Undo works. */
function lossAlways(command: ExpandedCommand, situation: CommandSituation): CommandQuestion | null {
    const words = command.subcommandArguments
    const [first] = words
    switch (command.subcommand) {
        case 'push':
            return pushLoss(words, situation)
        case 'clean':
            return !isCleanDryRun(words) && hasOption(words, [], 'xX')
                ? question('Delete ignored files?', "Undo can't bring back ignored files.", 'Delete files')
                : null
        case 'reflog':
            return first === 'expire' || first === 'delete' || first === 'drop'
                ? question(
                      'Delete reflog entries?',
                      "Undo can't bring back reflog entries.",
                      'Delete entries'
                  )
                : null
        case 'gc':
            return words.some(
                (word) => isLongOption(word, '--prune') && !/^[^=]+(=2\.weeks\.ago)?$/.test(word)
            )
                ? question(
                      'Delete unreachable commits?',
                      "Undo can't bring back objects that gc deletes.",
                      'Delete'
                  )
                : null
        case 'prune':
            return words.includes('-n') || words.includes('--dry-run')
                ? null
                : question(
                      'Delete unreachable commits?',
                      "Undo can't bring back objects that prune deletes.",
                      'Delete'
                  )
        case 'worktree':
            return first === 'remove' && hasOption(words, ['--force'], 'f')
                ? question(
                      'Force remove the worktree?',
                      "Undo can't bring back uncommitted changes in that worktree.",
                      'Remove worktree'
                  )
                : null
        case 'filter-branch':
            return question(
                'Rewrite history with filter-branch?',
                'Undo may not bring back everything filter-branch rewrites.',
                'Rewrite history'
            )
        case 'config':
            return ['unset', 'remove-section'].includes(operandsOf(words, ['-f', '--file'])[0]) ||
                hasOption(words, ['--unset', '--unset-all', '--remove-section'])
                ? question('Remove git settings?', "Undo can't bring back git settings.", 'Remove')
                : null
        case 'submodule':
            return words.includes('deinit') && hasOption(words, ['--force'], 'f')
                ? question(
                      'Force remove the submodule files?',
                      "Undo can't bring back uncommitted changes in a submodule.",
                      'Remove files'
                  )
                : null
        default:
            return null
    }
}

function deletesBranch(words: string[]): boolean {
    return words.some((word) => /^-[^-]*[dD]/.test(word)) || hasOption(words, ['--delete'])
}

/** A forced move, rename or copy can drop the commits of a branch that already has the name. */
function replacedBranchLoss(words: string[], cantUndo: string): CommandQuestion | null {
    if (deletesBranch(words)) return null
    const isForced = hasOption(words, ['--force'], 'f')
    const renames =
        words.some((word) => /^-[^-]*[MC]/.test(word)) ||
        (isForced && hasOption(words, ['--move', '--copy'], 'mc'))
    if (!renames && !isForced) return null
    const detail = `Commits only on that branch are lost. ${cantUndo}`
    return renames
        ? question('Replace a branch with that name?', detail, 'Replace branch')
        : question('Move the branch?', detail, 'Move branch')
}

/** Says why Undo won't bring `lost` back after the command, or null when it will. */
export function whyUndoFails(
    command: ExpandedCommand,
    situation: CommandSituation,
    lost: string
): string | null {
    const why = whenUndoIsOff(situation)
    if (why !== null) return `Undo can't bring ${lost} back ${why}.`
    return actsElsewhere(command) ? "Undo doesn't reach other folders." : null
}

/** Losses that Undo would bring back, asked about only while it can't. `cantUndo` ends each detail. */
function lossWithoutUndo(
    command: ExpandedCommand,
    situation: CommandSituation,
    cantUndo: string
): CommandQuestion | null {
    const words = command.subcommandArguments
    const [first] = words
    const discard = question(
        'Discard uncommitted changes?',
        `Your uncommitted changes can be lost. ${cantUndo}`,
        'Discard changes'
    )
    const moveBranch = replacedBranchLoss(['--force'], cantUndo)
    switch (command.subcommand) {
        case 'reset':
            return hasOption(words, ['--hard', '--merge']) ? discard : null
        case 'switch': {
            if (hasOption(words, ['--force', '--discard-changes'], 'f')) return discard
            // --force is also a shortening of --force-create, and git reads it as itself.
            const others = words.filter((word) => word !== '--force')
            return hasOption(others, ['--force-create'], 'C') ? moveBranch : null
        }
        case 'checkout': {
            const forces = hasOption(
                words,
                ['--force', '--patch', '--pathspec-from-file', '--ours', '--theirs'],
                'fp'
            )
            const makesBranch = hasOption(words, ['--orphan'], 'bB')
            // A lone name can be a file, whose changes checkout throws away.
            const namesFiles =
                words.includes('--') ||
                operandsOf(words).length > (makesBranch ? 2 : 0) ||
                words.includes('.')
            if (forces || namesFiles) return discard
            return hasOption(words, [], 'B') ? moveBranch : null
        }
        case 'restore':
            return onlyUnstages(words) ? null : discard
        case 'clean':
            return isCleanDryRun(words)
                ? null
                : question('Delete untracked files?', `The files are deleted. ${cantUndo}`, 'Delete files')
        case 'stash':
            if (first === 'drop')
                return question('Drop the stash?', `The stashed changes are lost. ${cantUndo}`, 'Drop stash')
            return first === 'clear'
                ? question('Drop every stash?', `The stashed changes are lost. ${cantUndo}`, 'Drop stashes')
                : null
        case 'branch':
            return (
                replacedBranchLoss(words, cantUndo) ??
                (words.some((word) => /^-[^-]*D/.test(word)) ||
                (hasOption(words, ['--delete'], 'd') && hasOption(words, ['--force'], 'f'))
                    ? question(
                          'Force delete the branch?',
                          `Commits only on that branch are lost. ${cantUndo}`,
                          'Delete branch'
                      )
                    : null)
            )
        case 'rm':
            return hasOption(words, ['--force'], 'f') ? discard : null
        case 'merge':
        case 'rebase':
        case 'cherry-pick':
        case 'revert':
        case 'am':
            return situation.hasUncommittedChanges && hasOption(words, ['--abort'])
                ? question(
                      `Abort the ${command.subcommand}?`,
                      `Changes made since the ${command.subcommand} stopped are lost. ${cantUndo}`,
                      'Abort'
                  )
                : null
        default:
            return null
    }
}

/** The question about what `command` can lose for good, or null when Undo can bring back all of it. */
export function commandLoss(command: ExpandedCommand, situation: CommandSituation): CommandQuestion | null {
    const loss = lossAlways(command, situation)
    if (loss) return loss
    const cantUndo = whyUndoFails(command, situation, 'them')
    return cantUndo === null ? null : lossWithoutUndo(command, situation, cantUndo)
}
