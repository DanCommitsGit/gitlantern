import { formatCommand } from '../../shared/git-actions'
import type { CommandPreview } from './command-preview'

export const RUN_COMMAND_LABEL = 'Run command…'
export const RUN_AFTER_LABEL = 'Run a command after…'
export const RUN_AFTER_KEY = 'X'
export const AFTER_EVERY_COMMIT_TEXT = 'After every commit'
export const COMMAND_HINT = "Runs with git's shell (sh) in the repository's top folder."
export const ONE_LINE_TEXT = 'A command is one line'
export const RUN_COMMAND_EXPLANATION =
    'Runs a command during the rebase, and stops the rebase if the command fails'
export const RUN_AFTER_EXPLANATION =
    'Runs a command once git has made this commit, and stops the rebase if the command fails'

export function afterCommitText(shortHash: string): string {
    return `After ${shortHash}`
}

// The command on the card of a control that adds commands, with `npm test` standing in for one.
export function runCommandPreview(explanation = RUN_COMMAND_EXPLANATION): CommandPreview {
    return { typedCommand: formatCommand(['rebase', '-i', '-x', 'npm test']), explanation }
}
