import { randomUUID } from 'node:crypto'
import { constants } from 'node:os'
import { StringDecoder } from 'node:string_decoder'
import { execa, type ExecaError } from 'execa'
import { textForShell } from '../../shared/typed-command/shell-text'
import type { TypedCommandState } from '../../shared/typed-command/typed-command-state'
import { withoutUrlCredentials } from '../../shared/url-credentials'
import { OUTLIVE_THE_APP, prepareGit, type GitRepository } from '../git/run-git'
import { loadWindowsJobs } from '../git/windows-jobs'
import { CommandOutput } from './command-output'
import { createProcessStopper } from './process-stopper'
import { takesSecrets } from './takes-secrets'
import { SHELL_ARGUMENTS, TYPED_TEXT_VARIABLE } from './shell-arguments'
import { createEscapeFilter } from './terminal-escapes'

const CHANGE_INTERVAL_MILLISECONDS = 100
const PROMPT_QUIET_MILLISECONDS = 400
// Output that a program left behind still holds open is closed once it has been quiet this long after git ended.
const ENDED_QUIET_MILLISECONDS = 200
// And this long after git was ended on purpose, however much is still printed.
const STOPPED_MAX_MILLISECONDS = 1000

export interface TypedCommandOptions {
    repository: GitRepository
    command: { kind: 'direct'; text: string; gitArguments: string[] } | { kind: 'shell'; text: string }
    /** Variables added on top of the ones every typed command gets. */
    environment?: NodeJS.ProcessEnv
    /** Which end of long output to keep. With `start`, git is ended once the limit is reached. */
    keep: 'start' | 'end'
    readsInput: boolean
    /** Called at most every 100 ms while the command changes, and once at the end. */
    onChange: (state: TypedCommandRunState) => void
}

/** The state of a command without what its caller knows about the line. */
export type TypedCommandRunState = Omit<TypedCommandState, 'onlyReads'>

export interface TypedCommandRun {
    readonly state: TypedCommandRunState
    /** True once no program the command started runs. Stays false where that can't be told. */
    haveAllProcessesEnded(): boolean
    /** Writes a line to the command, and shows it in the output unless the command takes passwords. */
    answer(text: string): void
    endInput(): void
    stop(): void
    /** Resolves for any exit code, and rejects when git can't be started. */
    readonly finished: Promise<TypedCommandRunState>
}

export function startTypedCommand(options: TypedCommandOptions): TypedCommandRun {
    const id = randomUUID()
    const text = withoutUrlCredentials(options.command.text)
    const output = new CommandOutput(options.keep)
    const isAnswerHidden = takesSecrets(options.command)
    let isRunning = true
    let exitCode: number | null = null
    let wasStopped = false
    let hasGitEnded = false
    let isCutShort = false
    let isQuiet = false
    let hasAsked = false
    let isInputEnded = false
    // Calls made before git has started.
    let earlyInput = ''
    let writeInput = (line: string): void => {
        earlyInput += line
    }
    let closeInput = (): void => {}
    let endProcesses = (): void => {}
    let closeOutput = (): void => {}
    let haveAllEnded = (): boolean => true

    let changeTimer: NodeJS.Timeout | undefined
    let lastChange = 0
    let promptTimer: NodeJS.Timeout | undefined

    // git has printed a prompt and nothing since.
    function isAtPrompt(): boolean {
        if (options.readsInput || hasGitEnded || wasStopped || isInputEnded) return false
        return isQuiet && output.endsInPrompt
    }

    function waitsFor(): TypedCommandState['waitsFor'] {
        if (!isRunning || isInputEnded) return null
        if (options.readsInput) return hasGitEnded || wasStopped ? null : 'input'
        return hasAsked ? 'answer' : null
    }

    function state(): TypedCommandRunState {
        return {
            id,
            text,
            output: output.text(isRunning && !isAtPrompt()),
            isCut: output.isCut,
            isRunning,
            exitCode,
            wasStopped,
            waitsFor: waitsFor()
        }
    }

    function reportChange(): void {
        changeTimer = undefined
        lastChange = Date.now()
        options.onChange(state())
    }

    function scheduleChange(): void {
        if (!isRunning || changeTimer !== undefined) return
        const delay = Math.max(0, lastChange + CHANGE_INTERVAL_MILLISECONDS - Date.now())
        changeTimer = setTimeout(reportChange, delay)
    }

    function show(piece: string): void {
        if (piece === '') return
        output.add(piece)
        isQuiet = false
        clearTimeout(promptTimer)
        promptTimer = setTimeout(() => {
            isQuiet = true
            if (!isAtPrompt()) return
            hasAsked = true
            scheduleChange()
        }, PROMPT_QUIET_MILLISECONDS)
        scheduleChange()
    }

    async function run(): Promise<void> {
        const jobs = await loadWindowsJobs()
        if (wasStopped) return
        const { command } = options
        const { fullArguments, env } = prepareGit({
            ...options.repository,
            gitArguments: command.kind === 'direct' ? command.gitArguments : SHELL_ARGUMENTS,
            environment: {
                GIT_PAGER: 'cat',
                PAGER: 'cat',
                GIT_TERMINAL_PROMPT: '0',
                TERM: 'dumb',
                ...options.environment,
                ...(command.kind === 'shell' && {
                    [TYPED_TEXT_VARIABLE]: textForShell(command.text, { platform: process.platform })
                })
            }
        })
        const subprocess = execa(options.repository.gitPath, fullArguments, {
            env,
            encoding: 'buffer',
            buffer: false,
            stdin: 'pipe',
            reject: false,
            killDescendants: true,
            ...OUTLIVE_THE_APP,
            detached: true
        })
        // Some failures to start, such as arguments that are too long, raise no event on a child process.
        if (subprocess.pid === undefined) {
            const { code, originalMessage } = (await subprocess) as ExecaError
            throw new Error(
                `Git couldn't be started: ${withoutUrlCredentials(code ?? originalMessage ?? 'unknown error')}`
            )
        }
        // In the same tick as the start, so that the job holds every program git starts.
        const stopper = createProcessStopper(subprocess, jobs)
        haveAllEnded = stopper.haveAllEnded
        const child = subprocess.nodeChildProcess

        const { stdin, stdout, stderr } = child
        // Writing to a command that has closed its input fails, which needs no report.
        stdin?.on('error', () => {})
        writeInput = (line) => {
            if (stdin?.writable) stdin.write(line)
        }
        closeInput = () => stdin?.end()
        if (earlyInput !== '') writeInput(earlyInput)
        if (isInputEnded) closeInput()

        let quietTimer: NodeJS.Timeout | undefined
        closeOutput = () => {
            stdin?.destroy()
            stdout?.destroy()
            stderr?.destroy()
        }
        // setImmediate lets output that has already arrived be read first.
        const closeWhenQuiet = (): void => {
            clearTimeout(quietTimer)
            quietTimer = setTimeout(() => setImmediate(closeOutput), ENDED_QUIET_MILLISECONDS)
        }
        endProcesses = stopper.end

        for (const stream of [stdout, stderr]) {
            const decoder = new StringDecoder('utf8')
            const withoutEscapes = createEscapeFilter()
            stream?.on('data', (chunk: Buffer) => {
                show(withoutEscapes(decoder.write(chunk)))
                if (hasGitEnded) closeWhenQuiet()
                else if (output.isFull && !isCutShort && !wasStopped) {
                    isCutShort = true
                    endProcesses()
                }
            })
        }
        scheduleChange()

        let hardCap: NodeJS.Timeout | undefined
        child.once('exit', (code, signal) => {
            hasGitEnded = true
            if (!wasStopped) {
                exitCode = isCutShort ? 0 : (code ?? 128 + (signal ? constants.signals[signal] : 0))
            }
            closeWhenQuiet()
            if (wasStopped || isCutShort) hardCap = setTimeout(closeOutput, STOPPED_MAX_MILLISECONDS)
        })
        try {
            await new Promise<void>((resolve) => {
                // A failed kill raises an error too; the process still closes.
                child.on('error', () => {})
                child.once('close', () => resolve())
            })
        } finally {
            clearTimeout(quietTimer)
            clearTimeout(hardCap)
        }
    }

    function end(): TypedCommandRunState {
        isRunning = false
        clearTimeout(changeTimer)
        clearTimeout(promptTimer)
        const finalState = state()
        options.onChange(finalState)
        return finalState
    }

    const finished = run().then(end, (error: unknown) => {
        end()
        throw error
    })
    // A caller that only follows onChange must not leave a rejection unhandled.
    finished.catch(() => {})

    const hasEnded = (): boolean => !isRunning || hasGitEnded || wasStopped

    return {
        get state() {
            return state()
        },
        haveAllProcessesEnded: () => haveAllEnded(),
        answer(line) {
            if (hasEnded() || isInputEnded) return
            writeInput(`${line}\n`)
            if (!isAnswerHidden) show(`${line}\n`)
        },
        endInput() {
            if (hasEnded()) return
            isInputEnded = true
            closeInput()
            scheduleChange()
        },
        stop() {
            if (!isRunning || wasStopped || isCutShort) {
                return
            }
            if (hasGitEnded) {
                // Git has its exit code; only programs it left behind still run.
                endProcesses()
                closeOutput()
                return
            }
            wasStopped = true
            endProcesses()
            scheduleChange()
        },
        finished
    }
}
