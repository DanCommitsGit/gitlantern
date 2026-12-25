import { deletesRemoteTracking, explainChange } from './command-explanation'
import { commandLoss, isCleanDryRun, whyUndoFails } from './command-loss'
import { actsElsewhere, whenUndoIsOff, type CommandSituation } from './command-situation'
import type { ExpandedCommand } from './expand-aliases'
import { hasOption } from './option-words'
import { isProvablySafePush } from './push-words'
import { readsOnly } from './reads-only'

export interface CommandEffect {
    // True for commands that change nothing, so no checkpoint for Undo is needed.
    onlyReads: boolean
    // One short sentence, or null when GitLantern doesn't know. Never guess that a command is safe.
    explanation: string | null
    // Whether Undo can take the whole change back.
    undo: 'covered' | 'not-covered' | 'unknown'
    // Set when the command can lose something Undo can't bring back.
    loses: string | null
    // Set for a push whose words don't prove that nothing is overwritten or deleted.
    needsPushCheck: boolean
}

// What these change is all local branches, tags, stashes, the index, files or branch remote settings.
const UNDOABLE = new Set([
    'add',
    'am',
    'apply',
    'branch',
    'checkout',
    'cherry-pick',
    'clean',
    'commit',
    'merge',
    'mv',
    'pull',
    'rebase',
    'reset',
    'restore',
    'revert',
    'rm',
    'stash',
    'switch',
    'tag'
])
// These change a remote, config, the reflog, objects, other worktrees or other things Undo leaves alone.
const NOT_UNDOABLE = new Set([
    'bisect',
    'clone',
    'config',
    'fetch',
    'filter-branch',
    'gc',
    'init',
    'maintenance',
    'notes',
    'prune',
    'push',
    'reflog',
    'remote',
    'repack',
    'replace',
    'submodule',
    'worktree'
])

function undoOf(command: ExpandedCommand, situation: CommandSituation): CommandEffect['undo'] {
    const { subcommand, subcommandArguments: words } = command
    if (subcommand === null) return 'unknown'
    if (NOT_UNDOABLE.has(subcommand)) return 'not-covered'
    if (!UNDOABLE.has(subcommand)) return 'unknown'
    if (whenUndoIsOff(situation) !== null || actsElsewhere(command)) return 'not-covered'
    if (hasOption(words, ['--recurse-submodules'])) return 'not-covered'
    if (subcommand === 'clean' && !isCleanDryRun(words) && hasOption(words, [], 'xX')) return 'not-covered'
    if (subcommand === 'branch' && deletesRemoteTracking(words)) return 'not-covered'
    // A second f lets clean delete repositories inside this one, which Undo may not bring back.
    const forces = words.filter((word) => /^-[^-]*f/.test(word) || word === '--force').join('')
    if (subcommand === 'clean' && /f.*f/.test(forces)) return 'unknown'
    // Stashing ignored files removes them, which Undo may not reverse.
    if (subcommand === 'stash' && hasOption(words, ['--all'], 'a')) return 'unknown'
    return 'covered'
}

// git settings given on the command line can make a plain push force or delete.
function hasSettings({ options }: ExpandedCommand): boolean {
    return options.some((option) => option === '-c' || option.startsWith('--config-env'))
}

/** What one command, with its aliases expanded, would do. */
export function commandEffect(command: ExpandedCommand, situation: CommandSituation): CommandEffect {
    if (command.isShellAlias) {
        return {
            onlyReads: false,
            explanation: `Runs a shell command from the alias ${command.subcommand}.`,
            undo: 'unknown',
            loses: null,
            needsPushCheck: false
        }
    }
    const needsPushCheck =
        command.subcommand === 'push' &&
        (hasSettings(command) || !isProvablySafePush(command.subcommandArguments))
    if (readsOnly(command)) {
        return {
            onlyReads: true,
            explanation: 'Changes nothing.',
            undo: 'covered',
            loses: null,
            needsPushCheck
        }
    }
    return {
        onlyReads: false,
        explanation: explainChange(
            command,
            situation,
            (lost) => whyUndoFails(command, situation, lost) ?? `Undo can bring ${lost} back.`
        ),
        undo: undoOf(command, situation),
        loses: commandLoss(command, situation)?.detail ?? null,
        needsPushCheck
    }
}
