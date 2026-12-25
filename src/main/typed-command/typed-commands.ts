// The commands typed in one window's repository. One runs at a time.
import type {
    TypedCommandContext,
    TypedCommandOptions,
    TypedCommandResult
} from '../../shared/gitlantern-api'
import type { RepositoryStatus } from '../../shared/repository-types'
import { isNoAnswer } from '../../shared/typed-command/no-answer'
import type { CommandQuestion } from '../../shared/typed-command/command-question'
import { lineEffect, type LineEffect } from '../../shared/typed-command/line-effect'
import { isDryRunPush } from '../../shared/typed-command/push-words'
import { readTypedCommand } from '../../shared/typed-command/read-typed-command'
import { situationOf } from '../../shared/typed-command/situation-of'
import type { TypedCommandState } from '../../shared/typed-command/typed-command-state'
import { COMMAND_IS_RUNNING } from '../command-is-running'
import { createEditFile, readCommentStyle, type EditFile } from '../git-questions/edit-file'
import type { RemoteCommands } from '../git-questions/asker'
import { readConfigFiles } from '../git/config-files'
import { readConfigList } from '../git/config-list'
import { reportGitWarning } from '../git/git-reports'
import { removeRebaseFiles } from '../git/rebase-messages'
import { findRepositoryPrograms } from '../git/repository-trust'
import type { GitRepository } from '../git/run-git'
import type { AppDataStore, RepositoryChangeListener } from '../repository-session'
import type { SettingsStore } from '../settings'
import { fingerprintPrograms, isTrusted, rememberTrust } from '../trusted-programs'
import type { UndoHistory } from '../undo/undo-history'
import { forDisplay } from './display-arguments'
import { watchIndexLocks, type IndexLocks } from './index-lock'
import { maskSecrets } from './mask-secrets'
import { findTargetRepositories, type TargetRepository } from './other-repositories'
import { checkPush, questionForPush } from './push-check'
import { readAliases } from './read-aliases'
import { readsInput } from './reads-input'
import { hasBisect } from '../git/bisect'
import { hasPushingSettings, readGitCommandNames, readIsColorOff } from './typed-context'
import { startTypedCommand, type TypedCommandRun, type TypedCommandRunState } from './typed-command-run'
import { argumentsOf, directArguments, lineGitCommands, type LineGitCommand } from './typed-line'
import { nextQuestion } from './typed-questions'
import { typedRecord } from './typed-record'
import { typedUndoScope } from './undo-scope'

const MAX_RECENT_TYPED_COMMANDS = 50
const PROCESS_END_WAIT_MILLISECONDS = 5000
const OPERATION_COMMANDS = ['am', 'cherry-pick', 'merge', 'rebase', 'revert']

/** What the commands need of the session they belong to. */
export interface TypedCommandsHost {
    repository(): GitRepository
    readStatus(): Promise<RepositoryStatus>
    /** Whether a rebase command, a clone or another action runs. */
    isBusy(): boolean
    remoteCommands(): RemoteCommands
    readRemoteTags(commands: RemoteCommands): Promise<void>
    store: AppDataStore
    settings: Pick<SettingsStore, 'get'>
    undoHistory: UndoHistory
    listener?: RepositoryChangeListener
}

// From the moment a line is entered until everything about the command is over.
interface Active {
    abort: AbortController
    run: TypedCommandRun | null
    locks: IndexLocks | null
    isStopRequested: boolean
    // The check before the start was cancelled.
    isCancelled: boolean
    // The repository was closed, so nothing more is reported.
    isForgotten: boolean
    finished: Promise<void>
    markFinished(): void
}

interface Plan {
    text: string
    repository: GitRepository
    status: RepositoryStatus
    effect: LineEffect
    commands: LineGitCommand[]
    targets: TargetRepository[]
    needsShell: boolean
    isColorOff: boolean
    asker: RemoteCommands
}

function createActive(): Active {
    const { promise, resolve } = Promise.withResolvers<void>()
    return {
        abort: new AbortController(),
        run: null,
        locks: null,
        isStopRequested: false,
        isCancelled: false,
        isForgotten: false,
        finished: promise,
        markFinished: resolve
    }
}

/** The last --cleanup the line's commands are given, or null. */
function cleanupOptionOf(commands: LineGitCommand[]): string | null {
    const words = commands.flatMap((command) => command.subcommandArguments)
    const values = words.flatMap((word, index) => {
        if (word === '--cleanup') return words.slice(index + 1, index + 2)
        return word.startsWith('--cleanup=') ? [word.slice('--cleanup='.length)] : []
    })
    return values.at(-1) ?? null
}

function abortsOperation({ subcommand, subcommandArguments }: LineGitCommand): boolean {
    return (
        OPERATION_COMMANDS.includes(subcommand ?? '') &&
        subcommandArguments.some((word) => word === '--abort' || word === '--quit')
    )
}

export class TypedCommands {
    private active: Active | null = null
    private state: TypedCommandState | null = null
    private isLocking = false
    // Keeps a sign-in given during the push check for the push itself, also across a confirmation.
    private pendingAsker: { text: string; asker: RemoteCommands } | null = null
    // Folder to the fingerprint of the programs the user was asked about.
    private readonly pendingTrust = new Map<string, string>()

    constructor(private readonly host: TypedCommandsHost) {}

    /** Whether a command that changes something runs, when nothing else may change the repository. */
    isChanging(): boolean {
        return this.isLocking
    }

    /** The open repository, for the reads the command box makes. */
    repository(): GitRepository {
        return this.host.repository()
    }

    /** Whether a command has been started, or is about to change the repository, and isn't over. */
    hasStarted(): boolean {
        return this.isLocking || (this.active !== null && this.active.run !== null)
    }

    readState(): TypedCommandState | null {
        return this.state
    }

    async readContext(): Promise<TypedCommandContext> {
        const repository = this.host.repository()
        const [aliases, gitCommandNames, isBisecting, isColorOff] = await Promise.all([
            this.readAliases(repository),
            readGitCommandNames(repository),
            hasBisect(repository),
            readIsColorOff(repository)
        ])
        return {
            aliases: Object.fromEntries(aliases),
            gitCommandNames: [...gitCommandNames],
            isBisecting,
            isColorOff,
            recentCommands: this.host.store.get('recentTypedCommands')[repository.repositoryPath] ?? []
        }
    }

    async run(text: string, options: TypedCommandOptions): Promise<TypedCommandResult> {
        if (this.active !== null || this.host.isBusy()) throw new Error(COMMAND_IS_RUNNING)
        const active = createActive()
        this.active = active
        let isStarted = false
        try {
            const result = await this.prepareAndStart(active, text, options)
            isStarted = result.kind === 'started'
            return active.isCancelled && !isStarted ? { kind: 'cancelled' } : result
        } catch (error) {
            if (active.isCancelled) return { kind: 'cancelled' }
            throw error
        } finally {
            if (!isStarted) this.release(active)
        }
    }

    /** Ends the check of a line whose command hasn't started, so that `run` resolves with `cancelled`. */
    cancelCheck(): void {
        const { active } = this
        if (active === null || active.run !== null) return
        active.isCancelled = true
        active.abort.abort()
    }

    /** Lists a line under Recent. A line that holds a secret is never written to disk. */
    remember(text: string, repository: GitRepository = this.host.repository()): void {
        const line = text.trim()
        if (maskSecrets(line) !== line) return
        const all = this.host.store.get('recentTypedCommands')
        const recent = [...new Set([line, ...(all[repository.repositoryPath] ?? [])])]
        this.host.store.set('recentTypedCommands', {
            ...all,
            [repository.repositoryPath]: recent.slice(0, MAX_RECENT_TYPED_COMMANDS)
        })
    }

    answer(id: string, text: string): void {
        this.runWith(id)?.answer(text)
    }

    endInput(id: string): void {
        this.runWith(id)?.endInput()
    }

    stop(id: string): void {
        if (this.active !== null && this.runWith(id) !== null) this.stopRun(this.active)
    }

    /** Stops the command, and resolves once it is over. */
    async end(): Promise<void> {
        const { active } = this
        if (active === null) return
        active.abort.abort()
        this.stopRun(active)
        await active.finished
    }

    /** For a repository that is closing. Resolves once the command is over. */
    forget(): Promise<void> {
        if (this.active !== null) this.active.isForgotten = true
        this.state = null
        this.pendingAsker = null
        this.pendingTrust.clear()
        return this.end()
    }

    // git can't run an alias either when it can't read the config.
    private async readAliases(repository: GitRepository): Promise<Map<string, string>> {
        return (await readAliases(repository)) ?? new Map()
    }

    private runWith(id: string): TypedCommandRun | null {
        const run = this.active?.run ?? null
        return run?.state.id === id ? run : null
    }

    private stopRun(active: Active): void {
        active.isStopRequested = true
        if (active.run === null) return
        active.locks?.noteHeld()
        active.run.stop()
    }

    private release(active: Active): void {
        if (this.active === active) {
            this.active = null
            this.isLocking = false
        }
        active.markFinished()
    }

    private async prepareAndStart(
        active: Active,
        text: string,
        { confirmedQuestions, trustedFolders }: TypedCommandOptions
    ): Promise<TypedCommandResult> {
        const typed = readTypedCommand(text, { platform: process.platform })
        if (typed.kind === 'problem') return { kind: 'problem', problem: typed.problem }

        const repository = this.host.repository()
        const [aliases, gitCommandNames] = await Promise.all([
            this.readAliases(repository),
            readGitCommandNames(repository)
        ])
        const commands = lineGitCommands(text, aliases, gitCommandNames)
        const targets = await findTargetRepositories(repository, commands)
        const untrusted = await this.findUntrusted(targets, trustedFolders)
        if (untrusted !== null) return untrusted

        const [status, isBisecting, isColorOff] = await Promise.all([
            this.host.readStatus(),
            hasBisect(repository),
            readIsColorOff(repository)
        ])
        const effect = lineEffect(text, {
            platform: process.platform,
            aliases,
            gitCommandNames,
            situation: situationOf(status, isBisecting)
        })
        if (effect === null) return { kind: 'problem', problem: 'not-git' }

        const pending = this.pendingAsker
        const isConfirming =
            confirmedQuestions.length > 0 && pending?.text === text && !pending.asker.hasCancelled
        const asker = isConfirming ? pending.asker : this.host.remoteCommands()
        this.pendingAsker = { text, asker }
        const plan: Plan = {
            text,
            repository,
            status,
            effect,
            commands,
            targets,
            needsShell: typed.needsShell,
            isColorOff,
            asker
        }

        if (this.host.settings.get('askBeforeTypedCommands')) {
            const pushes = commands.filter(
                (command) =>
                    !command.isShellAlias &&
                    command.subcommand === 'push' &&
                    // shortcut: a push with words the shell fills in isn't checked, and gets the general question.
                    !command.hasUnknownWord &&
                    !isDryRunPush(command.subcommandArguments)
            )
            const question = await nextQuestion({
                effect,
                confirmedQuestions,
                needsPushCheck:
                    pushes.length > 0 &&
                    (effect.needsPushCheck ||
                        (await Promise.all(targets.map((target) => hasPushingSettings(target.git)))).includes(
                            true
                        )),
                checkPushes: () => this.checkPushes(active, repository, pushes, asker)
            })
            active.abort.signal.throwIfAborted()
            if (question !== null) return { kind: 'question', question }
        }

        active.abort.signal.throwIfAborted()
        // Something else may have begun while the line was checked.
        if (this.host.isBusy()) throw new Error(COMMAND_IS_RUNNING)
        this.pendingAsker = null
        this.isLocking = !effect.onlyReads
        return { kind: 'started', id: await this.start(active, plan) }
    }

    private async findUntrusted(
        targets: TargetRepository[],
        trustedFolders: string[]
    ): Promise<Extract<TypedCommandResult, { kind: 'untrusted' }> | null> {
        const { store } = this.host
        // The open repository comes first. --git-dir can give another one the same top folder.
        const [open, ...others] = targets
        for (const target of others) {
            if (target.gitFolder === open.gitFolder) continue
            const programs = await findRepositoryPrograms(target.git)
            if (isTrusted(store, target.path, programs)) continue
            const asked = this.pendingTrust.get(target.path)
            if (trustedFolders.includes(target.path) && asked === fingerprintPrograms(programs)) {
                rememberTrust(store, target.path, programs)
                continue
            }
            this.pendingTrust.set(target.path, fingerprintPrograms(programs))
            return { kind: 'untrusted', folder: target.path, programs }
        }
        return null
    }

    private async checkPushes(
        active: Active,
        repository: GitRepository,
        pushes: LineGitCommand[],
        asker: RemoteCommands
    ): Promise<CommandQuestion[]> {
        const { signal } = active.abort
        const questions: CommandQuestion[] = []
        for (const push of pushes) {
            const check = await asker.runAsking(repository, {}, (environment) =>
                checkPush(repository, argumentsOf(push), { environment, signal })
            )
            const question = check && questionForPush(check)
            if (question) questions.push(question)
        }
        return questions
    }

    // Resolves with the command's id once git has been started.
    private start(active: Active, plan: Plan): Promise<string> {
        const { promise: started, resolve, reject } = Promise.withResolvers<string>()
        this.execute(active, plan, resolve).catch(reject)
        return started
    }

    private async execute(active: Active, plan: Plan, onStarted: (id: string) => void): Promise<void> {
        const { repository, effect, commands, asker } = plan
        const onlyReads = effect.onlyReads
        let ranArguments: ReturnType<typeof forDisplay> | null = null
        let failure: string | null = null
        const runGitCommand = async (): Promise<void> => {
            active.locks = onlyReads ? null : watchIndexLocks(plan.targets.map((target) => target.gitFolder))
            const editFile = this.editorFor(plan)
            await asker.runAsking(
                repository,
                { editFile, onTouchKeyCancel: () => this.stopRun(active) },
                async (environment) => {
                    const direct = plan.needsShell ? null : directArguments(plan.text)
                    const [expanded] = commands
                    const isCredential = expanded?.subcommand?.startsWith('credential') === true
                    if (direct !== null) {
                        ranArguments = forDisplay(isCredential ? argumentsOf(expanded) : direct, {
                            isColorOff: plan.isColorOff
                        })
                    }
                    // Closing can come while Undo saves the repository's state.
                    active.abort.signal.throwIfAborted()
                    const run = startTypedCommand({
                        repository,
                        command:
                            ranArguments === null
                                ? { kind: 'shell', text: plan.text }
                                : {
                                      kind: 'direct',
                                      text: plan.text,
                                      gitArguments: ranArguments.gitArguments
                                  },
                        environment,
                        keep: onlyReads ? 'start' : 'end',
                        readsInput:
                            direct !== null && expanded !== undefined && readsInput(argumentsOf(expanded)),
                        onChange: (state) => {
                            if (state.isRunning) this.publish(active, state, onlyReads)
                        }
                    })
                    active.run = run
                    this.publish(active, run.state, onlyReads)
                    this.remember(plan.text, plan.repository)
                    onStarted(run.state.id)
                    if (active.isStopRequested) this.stopRun(active)
                    await run.finished
                }
            )
        }

        try {
            await this.withUndo(plan, runGitCommand)
        } catch (error) {
            // Before git has started, the caller gets the error.
            if (active.run === null) {
                this.release(active)
                throw error
            }
            const message = maskSecrets(error instanceof Error ? error.message : String(error))
            reportGitWarning(`A typed command failed: ${message}`)
            // A command that ended keeps its own output.
            if (active.run.state.exitCode === null) failure = message
        }
        await this.finish(active, plan, ranArguments, failure).catch((error: unknown) =>
            reportGitWarning(`Couldn't finish a typed command: ${maskSecrets(String(error))}`)
        )
    }

    private editorFor({ repository, targets, commands }: Plan): EditFile {
        const commentOptions = commands.flatMap((command) =>
            command.options.flatMap((option, index) =>
                option === '-c' && /^(core\.comment|commit\.cleanup)/i.test(command.options[index + 1] ?? '')
                    ? ['-c', command.options[index + 1]]
                    : []
            )
        )
        return createEditFile(
            async () => {
                // Read when git asks, so a repository the line has just made counts too.
                const current = await findTargetRepositories(repository, commands)
                const entries = await readConfigList(repository, repository.repositoryPath)
                const { global } = await readConfigFiles(repository, repository.repositoryPath, entries)
                return {
                    folders: [...targets, ...current].flatMap((target) => [
                        target.gitFolder,
                        target.commonFolder
                    ]),
                    files: global === null ? [] : [global]
                }
            },
            () => readCommentStyle(repository, commentOptions, cleanupOptionOf(commands))
        )
    }

    private async withUndo(plan: Plan, run: () => Promise<void>): Promise<void> {
        const { repository, status, effect, commands, text } = plan
        const { undoHistory } = this.host
        if (effect.onlyReads) return run()

        // Stays stopped when the status can't be read, as after the repository is closed.
        const isStopped = async (): Promise<boolean> =>
            this.host.readStatus().then(
                (current) => current.operation !== null,
                () => true
            )
        if (status.operation !== null) {
            if (!commands.some(abortsOperation)) {
                return undoHistory.recordContinuation(repository, isStopped, run)
            }
            await run()
            if (!(await isStopped())) await undoHistory.forgetStopped()
            return
        }
        const untrackedPaths = status.unstaged
            .filter((change) => change.status === '?')
            .map((change) => change.path)
        const undo = typedUndoScope(effect, text, untrackedPaths)
        return undo === null ? run() : undoHistory.record(repository, { ...undo, isStopped }, run)
    }

    private async finish(
        active: Active,
        plan: Plan,
        ranArguments: ReturnType<typeof forDisplay> | null,
        failure: string | null
    ): Promise<void> {
        const run = active.run!
        const finalState = run.state
        try {
            if (finalState.wasStopped) await this.removeLocks(active, run)
            if (plan.status.operation?.kind === 'rebase' && !plan.effect.onlyReads) {
                await removeRebaseFiles(plan.targets[0].gitFolder)
            }
            const contactsRemote =
                plan.effect.fetches || plan.commands.some((command) => command.subcommand === 'push')
            if (!active.isForgotten && contactsRemote && finalState.exitCode === 0) {
                await this.host.readRemoteTags(plan.asker)
            }
        } finally {
            // Released first, so the window's next request isn't refused.
            this.release(active)
            if (!active.isForgotten) this.report(active, plan, finalState, ranArguments, failure)
        }
    }

    private report(
        active: Active,
        plan: Plan,
        finalState: TypedCommandRunState,
        ranArguments: ReturnType<typeof forDisplay> | null,
        failure: string | null
    ): void {
        const { listener } = this.host
        const record = typedRecord(plan.repository, finalState, ranArguments, failure)
        listener?.onTypedCommandRecord?.(record)
        const { onlyReads } = plan.effect
        this.publish(active, finalState, onlyReads)
        listener?.onCommandsEnd?.({
            command: record.typedCommand,
            output: record.output,
            // A search that finds nothing exits with 1 and hasn't failed.
            exitCode: isNoAnswer({ ...finalState, onlyReads }) ? 0 : finalState.exitCode,
            wasStopped: finalState.wasStopped
        })
        if (!onlyReads) listener?.onChange()
    }

    private async removeLocks(active: Active, run: TypedCommandRun): Promise<void> {
        const deadline = Date.now() + PROCESS_END_WAIT_MILLISECONDS
        while (!run.haveAllProcessesEnded()) {
            if (Date.now() > deadline) return
            await new Promise((resolve) => setTimeout(resolve, 50))
        }
        await active.locks?.removeLeft()
    }

    private publish(active: Active, state: TypedCommandRunState, onlyReads: boolean): void {
        if (active.isForgotten) return
        this.state = { ...state, text: maskSecrets(state.text), onlyReads }
        this.host.listener?.onTypedCommandChanged?.(this.state)
    }
}
