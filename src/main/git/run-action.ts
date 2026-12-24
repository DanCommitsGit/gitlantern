import { formatCommand, type GitAction } from '../../shared/git-actions'
import type { CommandRecord } from '../../shared/command-record'
import { createProgressLines, withoutOverwrittenText } from './progress-lines'
import { shortenForLog } from '../log-text'
import { withoutUrlCredentials } from '../../shared/url-credentials'
import { reportGitWarning } from './git-reports'
import { runGit, type Git } from './run-git'

// Enough for git's message, without the pages of output a failed hook can print.
const MAX_LOGGED_OUTPUT_LENGTH = 2000

// Hooks during a commit, and slow remotes during fetch, pull and push, can run for a while.
export const ACTION_TIMEOUT_MILLISECONDS = 10 * 60 * 1000

export interface RunActionOptions {
    signal?: AbortSignal
    /** Called with the newest line of git's progress output while the action runs. */
    onProgress?: (line: string) => void
    /** How long git may run before it is stopped. Defaults to ACTION_TIMEOUT_MILLISECONDS; 0 means no limit. */
    timeoutMilliseconds?: number
    /** Variables for git that aren't shown as part of the command. */
    environment?: NodeJS.ProcessEnv
    /** What the log says instead of the command and git's output, for commands that hold secrets. */
    logDescription?: string
}

export async function runAction(
    repository: Git & { repositoryPath?: string },
    action: GitAction,
    options: RunActionOptions = {}
): Promise<CommandRecord> {
    const result = await runGit({
        ...repository,
        gitArguments: action.gitArguments,
        stdin: action.stdin,
        timeoutMilliseconds: options.timeoutMilliseconds ?? ACTION_TIMEOUT_MILLISECONDS,
        signal: options.signal,
        logDescription: options.logDescription,
        onStderr: options.onProgress === undefined ? undefined : createProgressLines(options.onProgress),
        // With no terminal to type into, git fails instead of waiting for a password.
        environment: {
            ...(action.contactsRemote ? { GIT_TERMINAL_PROMPT: '0' } : {}),
            ...action.environment,
            ...options.environment
        }
    })

    const exactCommand = formatCommand(result.fullArguments, action.environment)
    // Git prints some failures, such as "nothing to commit", to stdout.
    const output = withoutUrlCredentials(
        withoutOverwrittenText(`${result.stdout.toString()}${result.stderr.toString()}`).trim()
    )
    if (result.exitCode !== 0) {
        reportGitWarning(
            options.logDescription === undefined
                ? `${exactCommand} exited with ${result.exitCode}: ${shortenForLog(output, MAX_LOGGED_OUTPUT_LENGTH)}`
                : `${options.logDescription} exited with ${result.exitCode}`
        )
    }

    return {
        typedCommand: formatCommand(action.typedArguments, action.environment),
        ranCommand: formatCommand(action.gitArguments, action.environment),
        exactCommand,
        differsFromTyped: action.differsFromTyped === true,
        exitCode: result.exitCode,
        output,
        finishedAt: Date.now()
    }
}
