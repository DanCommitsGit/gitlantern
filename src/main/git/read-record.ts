import type { CommandRecord } from '../../shared/command-record'
import { formatCommand, type GitAction } from '../../shared/git-actions'
import type { GitResult } from './run-git'

/** The record of a command that only reads, for the command history, without its output. */
export function readRecordOf(action: GitAction, result: GitResult): CommandRecord {
    return {
        typedCommand: formatCommand(action.typedArguments),
        ranCommand: formatCommand(action.gitArguments),
        exactCommand: formatCommand(result.fullArguments),
        differsFromTyped: true,
        exitCode: result.exitCode,
        output: '',
        finishedAt: Date.now()
    }
}
