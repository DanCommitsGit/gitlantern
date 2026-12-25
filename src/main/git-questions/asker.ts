import type { CommandRecord } from '../../shared/command-record'
import { formatCommand, type GitAction } from '../../shared/git-actions'
import type { GitQuestionAnswer, NewGitQuestion } from '../../shared/git-questions'
import { ACTION_TIMEOUT_MILLISECONDS, runAction } from '../git/run-action'
import { runGit, type Git } from '../git/run-git'
import { askpassVariables } from './askpass-variables'
import type { EditFile } from './edit-file'
import { EDIT_PROMPT_KIND } from './askpass-script'
import { editorVariables } from './editor-variables'
import { startPausableTimer } from './pausable-timer'
import type { AskpassHandler, AskpassRequest, QuestionServer } from './question-server'
import { readPrompt, type ReadPrompt } from './read-prompt'

export const CANCELLED_QUESTION_OUTPUT = 'You cancelled the question, so git stopped.'

/** Shows a question to the user. Resolves null when the user cancels, or when `signal` withdraws the question. */
export type AskUser = (question: NewGitQuestion, signal: AbortSignal) => Promise<GitQuestionAnswer | null>

/** Runs the git commands of one action that contacts a remote. */
export interface RemoteCommands {
    /** True once the user has cancelled a question, after which nothing more is asked. */
    readonly hasCancelled?: boolean
    run: typeof runAction
    /** Runs a command that may only use answers already given. */
    runQuietly<Result>(
        repository: Git & { repositoryPath?: string },
        run: (environment: NodeJS.ProcessEnv, signal?: AbortSignal) => Promise<Result>
    ): Promise<Result>
    /**
     * Runs a command with no time limit on its questions. With `editFile`, git's editor asks through it too.
     * `onTouchKeyCancel` is to stop git, which ssh otherwise keeps waiting.
     */
    runAsking<Result>(
        repository: Git & { repositoryPath?: string },
        options: AskingOptions,
        run: (environment: NodeJS.ProcessEnv) => Promise<Result>
    ): Promise<Result>
}

export interface AskingOptions {
    editFile?: EditFile
    onTouchKeyCancel?: () => void
}

export const NOT_ASKING: RemoteCommands = {
    run: runAction,
    runQuietly: (_repository, run) => run({}),
    // An editor would wait with nothing on screen.
    runAsking: (_repository, _options, run) =>
        run({ GIT_TERMINAL_PROMPT: '0', GIT_EDITOR: 'false', GIT_SEQUENCE_EDITOR: 'false' })
}

export interface AskerDependencies {
    server: QuestionServer
    scriptPath(): Promise<string>
    askUser: AskUser
}

/**
 * Answers git's and ssh's questions for one action, by asking the user. Answers are kept in memory for the action's
 * later commands, so make a new Asker for each action.
 */
export class Asker implements RemoteCommands {
    private readonly answers = new Map<string, string>()
    // Once the user cancels, the rest of the action asks nothing.
    private isCancelled = false

    get hasCancelled(): boolean {
        return this.isCancelled
    }

    constructor(private readonly dependencies: AskerDependencies) {}

    readonly run: typeof runAction = async (repository, action, options = {}) => {
        const stop = new AbortController()
        const timeoutMilliseconds = options.timeoutMilliseconds ?? ACTION_TIMEOUT_MILLISECONDS
        // The time limit doesn't count while a question waits for the user.
        const timer =
            timeoutMilliseconds > 0
                ? startPausableTimer(timeoutMilliseconds, () =>
                      stop.abort(new Error('Git took too long and was stopped'))
                  )
                : null
        let hasCancelledQuestion = false
        let isStoppedByCancel = false

        const askUser: AskUser = async (question, signal) => {
            timer?.pause()
            try {
                return await this.dependencies.askUser(question, signal)
            } finally {
                timer?.resume()
            }
        }
        const onCancel = (question: ReadPrompt): void => {
            hasCancelledQuestion = true
            // ssh ignores what its touch prompt exits with, so only stopping git ends the wait.
            if (question.kind === 'touch-key') {
                isStoppedByCancel = true
                stop.abort()
            }
        }

        let record: CommandRecord
        try {
            record = await this.whileAnswering(repository, askUser, onCancel, (environment) =>
                runAction(repository, action, {
                    ...options,
                    environment: { ...options.environment, ...environment },
                    signal: AbortSignal.any([stop.signal, ...(options.signal ? [options.signal] : [])]),
                    timeoutMilliseconds: 0
                })
            )
        } catch (error) {
            if (!isStoppedByCancel || options.signal?.aborted) throw error
            record = stoppedRecord(action)
        } finally {
            timer?.stop()
        }
        return hasCancelledQuestion && record.exitCode !== 0
            ? { ...record, output: CANCELLED_QUESTION_OUTPUT }
            : record
    }

    async runQuietly<Result>(
        repository: Git & { repositoryPath?: string },
        run: (environment: NodeJS.ProcessEnv, signal?: AbortSignal) => Promise<Result>
    ): Promise<Result> {
        const stop = new AbortController()
        const onCancel = (question: ReadPrompt): void => {
            if (question.kind === 'touch-key') stop.abort()
        }
        return this.whileAnswering(repository, null, onCancel, (environment) => run(environment, stop.signal))
    }

    runAsking<Result>(
        repository: Git & { repositoryPath?: string },
        { editFile, onTouchKeyCancel }: AskingOptions,
        run: (environment: NodeJS.ProcessEnv) => Promise<Result>
    ): Promise<Result> {
        const onCancel = (question: ReadPrompt): void => {
            if (question.kind === 'touch-key') onTouchKeyCancel?.()
        }
        return this.whileAnswering(repository, this.dependencies.askUser, onCancel, run, editFile)
    }

    // Runs one git command with the variables that make git and ssh ask here.
    private async whileAnswering<Result>(
        repository: Git & { repositoryPath?: string },
        askUser: AskUser | null,
        onCancel: (question: ReadPrompt) => void,
        run: (environment: NodeJS.ProcessEnv) => Promise<Result>,
        editFile?: EditFile
    ): Promise<Result> {
        const askedHere = new Set<string>()
        const handler: AskpassHandler = async (request, signal) => {
            if (request.promptKind !== EDIT_PROMPT_KIND) {
                return this.answer(request, signal, askedHere, askUser, onCancel)
            }
            // Cancelling an edit fails only the editor, and git's later questions are still asked.
            if (editFile === undefined || askUser === null) return null
            return (await editFile(request.prompt, askUser, signal)) ? '' : null
        }
        const [scriptPath, askPassSetting, registration] = await Promise.all([
            this.dependencies.scriptPath(),
            runGit({ ...repository, gitArguments: ['config', '--get', 'core.askPass'] }),
            this.dependencies.server.register(handler)
        ])
        try {
            return await run({
                ...askpassVariables(process.platform, process.env, scriptPath, askPassSetting.exitCode === 0),
                GIT_TERMINAL_PROMPT: '0',
                GITLANTERN_ASK_PORT: String(registration.port),
                GITLANTERN_ASK_TOKEN: registration.token,
                ...(editFile === undefined ? {} : editorVariables(scriptPath))
            })
        } finally {
            registration.unregister()
        }
    }

    private async answer(
        request: AskpassRequest,
        signal: AbortSignal,
        askedHere: Set<string>,
        askUser: AskUser | null,
        onCancel: (question: ReadPrompt) => void
    ): Promise<string | null> {
        const question = readPrompt(request.prompt, request.promptKind)
        const key = answerKeyOf(question)
        // The same process asking again means the answer was wrong. git starts a process for each remote and for each
        // ssh connection, so a question asked again by another process gets the same answer. The process id
        // of git itself reads as '1' on Windows, which says nothing about who asks, so it never counts as a retry.
        const asked = `${request.askingProcess} ${key}`
        const isRetry = key !== null && request.askingProcess !== '1' && askedHere.has(asked)
        askedHere.add(asked)
        if (isRetry) this.answers.delete(key)
        const remembered = key === null ? undefined : this.answers.get(key)
        if (remembered !== undefined) return remembered

        if (askUser === null || this.isCancelled) {
            onCancel(question)
            return null
        }
        const answer = await askUser(toShow(question, isRetry), signal)
        if (signal.aborted) return null
        if (answer === null) {
            this.isCancelled = true
            onCancel(question)
            return null
        }
        return this.remember(question, answer)
    }

    // Returns what git or ssh is to be told.
    private remember(question: ReadPrompt, answer: GitQuestionAnswer): string {
        if (question.kind === 'sign-in') {
            const username = question.username ?? answer.username
            this.answers.set(answerKeyOf({ ...question, asksFor: 'username' })!, username)
            this.answers.set(answerKeyOf({ ...question, asksFor: 'password', username })!, answer.secret)
            return question.asksFor === 'username' ? username : answer.secret
        }
        const text = question.kind === 'new-server' ? 'yes' : answer.secret
        const key = answerKeyOf(question)
        if (key !== null) this.answers.set(key, text)
        return text
    }
}

// Questions with the same key have the same answer. Null when an answer can't be used again.
function answerKeyOf(question: ReadPrompt): string | null {
    if (question.kind === 'touch-key') return null
    if (question.kind !== 'sign-in') return JSON.stringify(question)
    const { asksFor, address, username } = question
    return JSON.stringify(asksFor === 'username' ? [asksFor, address] : [asksFor, address, username])
}

function toShow(question: ReadPrompt, isRetry: boolean): NewGitQuestion {
    if (question.kind !== 'sign-in') return { ...question, isRetry }
    const { address, username } = question
    return { kind: 'sign-in', address, username, isRetry }
}

// The record of a command that was stopped, so git gave no exit code or output.
function stoppedRecord(action: GitAction): CommandRecord {
    const ranCommand = formatCommand(action.gitArguments, action.environment)
    return {
        typedCommand: formatCommand(action.typedArguments, action.environment),
        ranCommand,
        exactCommand: ranCommand,
        differsFromTyped: action.differsFromTyped === true,
        exitCode: 1,
        output: CANCELLED_QUESTION_OUTPUT,
        finishedAt: Date.now()
    }
}
