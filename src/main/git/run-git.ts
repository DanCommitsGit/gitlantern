import { existsSync } from 'node:fs'
import { StringDecoder } from 'node:string_decoder'
import { execa } from 'execa'
import { withoutUrlCredentials } from '../../shared/url-credentials'
import { closeOutputAfterStop } from './close-output-after-stop'
import { reportGitWarning } from './git-reports'

const DEFAULT_TIMEOUT_MILLISECONDS = 30_000
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024

/** The settings every git that `prepareGit` sets up runs with. None may hold a quote. */
export const SAFETY_SETTINGS = ['safe.bareRepository=explicit']

/** A git program, and the environment variables it needs on top of the app's own. */
export interface Git {
    gitPath: string
    gitEnvironment?: NodeJS.ProcessEnv
    /** For the included git, the system settings file of the installed git, which may not exist yet. */
    installedSystemFile?: string | null
}

export type GitRepository = Git & { repositoryPath: string }

export interface GitCommand extends Git {
    repositoryPath?: string
    gitArguments: string[]
    stdin?: string | Uint8Array
    /** Git's time limit. It defaults to 30 seconds, and 0 means no limit. */
    timeoutMilliseconds?: number
    signal?: AbortSignal
    /** Variables for this command, added on top of the app's environment and `gitEnvironment`. */
    environment?: NodeJS.ProcessEnv
    /** Called with each piece of stderr as it arrives, before the command finishes. */
    onStderr?: (chunk: string) => void
    /** What the log says instead of the command and git's output, for commands that hold secrets. */
    logDescription?: string
}

export interface GitResult {
    fullArguments: string[]
    exitCode: number
    stdout: Buffer
    stderr: Buffer
}

function isProgramFile(filePath: string): boolean {
    return /\.(com|exe)$/i.test(filePath) && existsSync(filePath)
}

/** The execa options that let a running git finish after the app quits. */
export const OUTLIVE_THE_APP = {
    // Keeps execa from stopping git when the app quits.
    cleanup: false,
    // On Windows, Node ends the programs it started when the app ends, unless they are detached. A git that is
    // ended while it is starting another program leaves that program suspended for good.
    detached: process.platform === 'win32'
}

type GitInvocation = Pick<
    GitCommand,
    'gitPath' | 'repositoryPath' | 'gitArguments' | 'gitEnvironment' | 'environment'
>

/** The arguments and environment to start git with. Throws when `gitPath` can't be run. */
export function prepareGit(command: GitInvocation): { fullArguments: string[]; env: NodeJS.ProcessEnv } {
    // On Windows, execa hands cmd.exe anything that isn't an existing program file, and a missing git would
    // then look like a git command that failed.
    if (process.platform === 'win32' && !isProgramFile(command.gitPath)) {
        throw new Error(`Not a program that can be run: ${command.gitPath}`)
    }
    const fullArguments = [
        ...(command.repositoryPath === undefined ? [] : ['-C', command.repositoryPath]),
        ...SAFETY_SETTINGS.flatMap((setting) => ['-c', setting]),
        ...command.gitArguments
    ]
    return { fullArguments, env: { ...command.gitEnvironment, ...command.environment } }
}

// Resolves for any exit code, and rejects when git can't start, times out, is cancelled or exceeds the output limit.
export async function runGit(command: GitCommand): Promise<GitResult> {
    command.signal?.throwIfAborted()
    const { fullArguments, env } = prepareGit(command)
    const timeoutMilliseconds = command.timeoutMilliseconds ?? DEFAULT_TIMEOUT_MILLISECONDS
    const subprocess = execa(command.gitPath, fullArguments, {
        encoding: 'buffer',
        stripFinalNewline: false,
        input: command.stdin ?? '',
        env,
        maxBuffer: MAX_OUTPUT_BYTES,
        timeout: timeoutMilliseconds,
        cancelSignal: command.signal,
        // Stopping git alone would leave the programs that git started running.
        killDescendants: true,
        ...OUTLIVE_THE_APP,
        reject: false
    })
    // execa reports a timeout only once the command has ended, so closeOutputAfterStop gets a timer of its own.
    const stopSignals = [
        command.signal,
        timeoutMilliseconds > 0 ? AbortSignal.timeout(timeoutMilliseconds) : undefined
    ].filter((signal) => signal !== undefined)
    closeOutputAfterStop(subprocess.nodeChildProcess, AbortSignal.any(stopSignals))
    const { onStderr } = command
    if (onStderr !== undefined) {
        // A chunk can end partway through a character.
        const decoder = new StringDecoder('utf8')
        subprocess.stderr.on('data', (chunk: Buffer) => onStderr(decoder.write(chunk)))
    }

    const result = await subprocess
    if (result.failed) {
        command.signal?.throwIfAborted()
        // Git didn't start, hit a limit, or was ended by a signal.
        if (result.timedOut || result.isMaxBuffer || result.exitCode === undefined) {
            reportGitWarning(
                command.logDescription === undefined
                    ? withoutUrlCredentials(
                          result.shortMessage ?? `git ${fullArguments.join(' ')} was stopped or did not run`
                      )
                    : `${command.logDescription} was stopped or did not run`
            )
            if (command.logDescription !== undefined) throw new Error("Git couldn't run")
            throw result
        }
    }
    return {
        fullArguments,
        exitCode: result.exitCode ?? 0,
        stdout: Buffer.from(result.stdout),
        stderr: Buffer.from(result.stderr)
    }
}

/** Git's stdout as text. Rejects with git's error message when the command fails. */
export async function readGitOutput(repository: GitRepository, gitArguments: string[]): Promise<string> {
    const result = await runGit({ ...repository, gitArguments })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return result.stdout.toString()
}
