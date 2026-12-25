import type { CommandRecord } from '../../shared/command-record'
import { formatCommand } from '../../shared/git-actions'
import type { UndoDirection, UndoOutcome, UndoState, UndoStep } from '../../shared/undo'
import { hasBisect } from '../git/bisect'
import { reportGitWarning } from '../git/git-reports'
import { runAction } from '../git/run-action'
import type { GitRepository } from '../git/run-git'
import { readCheckpoint, type Checkpoint, type CheckpointScope } from './checkpoint'
import { differenceOf, isEmptyDifference } from './checkpoint-difference'
import { missingUpstreamsOf, refusalReason } from './undo-check'
import { planRestore, restoreOf, type RecordedChange } from './undo-plan'

const MAX_ENTRIES = 100

type CommitMessage = { summary: string; description: string }

interface UndoEntry extends RecordedChange {
    label: string
    scope: CheckpointScope
    commitMessage: CommitMessage | null
}

/** How to record one action. */
export interface RecordOptions {
    // What the action did, worded to follow "Undo ", such as `switch to fix`.
    label: string
    scope: CheckpointScope
    commitMessage?: CommitMessage
    /**
     * Says whether git stopped partway, as a merge does on a conflict. If so, the action is recorded once
     * `recordContinuation` finishes it, using the checkpoint from before it began.
     */
    isStopped?: () => Promise<boolean>
}

/**
 * The actions in one repository that Undo can take back and Redo can do again, newest last. Each entry keeps the
 * checkpoints before and after its action, and Undo or Redo only runs when what the action changed is still as it
 * left it. The checkpoints' trees are objects in the repository that no ref points to.
 */
export class UndoHistory {
    private undoEntries: UndoEntry[] = []
    private redoEntries: UndoEntry[] = []
    // An action git stopped partway, waiting for Continue.
    private stopped: { label: string; scope: CheckpointScope; before: Checkpoint } | null = null
    // Runs recorded actions, Undo and Redo one at a time, so no checkpoint is read while another of them runs.
    private queue: Promise<unknown> = Promise.resolve()
    // Settles once the newest action has been added to the history, which happens after its result is returned.
    private recording: Promise<void> = Promise.resolve()
    // Counts calls to `clear()`, so an action still being recorded isn't added after the repository's history was cleared.
    private clearCount = 0

    /** The Undo and Redo steps, after every action started so far has been added to the history. */
    async readState(): Promise<UndoState> {
        await this.recording
        return this.state()
    }

    state(): UndoState {
        return {
            undo: this.stepOf(this.undoEntries.at(-1), 'undo'),
            redo: this.stepOf(this.redoEntries.at(-1), 'redo')
        }
    }

    clear(): void {
        this.clearCount += 1
        this.undoEntries = []
        this.redoEntries = []
        this.stopped = null
    }

    /**
     * Runs `action` and records what it changed in the parts of the repository that the scope names. The result is
     * returned as soon as the action finishes, and the action is added to the history after that. A checkpoint that
     * can't be read never changes the action's result; the action then just isn't recorded.
     */
    record<Result>(
        repository: GitRepository,
        options: RecordOptions,
        action: () => Promise<Result>
    ): Promise<Result> {
        return this.enqueueRecording(async () => {
            const before = await this.readQuietly(repository, options.scope, options.label)
            const result = await action()
            const { clearCount } = this
            const finish = async (): Promise<void> => {
                if (before === null) return
                if (options.isStopped !== undefined && (await options.isStopped().catch(() => false))) {
                    if (this.clearCount === clearCount) {
                        this.stopped = { label: options.label, scope: options.scope, before }
                    }
                    return
                }
                await this.add(repository, { ...options, before }, clearCount)
            }
            return { result, finish }
        })
    }

    /** Runs Continue, and records the stopped action once git has finished it. */
    recordContinuation<Result>(
        repository: GitRepository,
        isStopped: () => Promise<boolean>,
        action: () => Promise<Result>
    ): Promise<Result> {
        return this.enqueueRecording(async () => {
            const result = await action()
            const { clearCount } = this
            const finish = async (): Promise<void> => {
                const { stopped } = this
                if (
                    stopped !== null &&
                    !(await isStopped().catch(() => true)) &&
                    this.clearCount === clearCount
                ) {
                    this.stopped = null
                    await this.add(repository, stopped, clearCount)
                }
            }
            return { result, finish }
        })
    }

    /** Forgets the action git stopped partway, after it was aborted. */
    async forgetStopped(): Promise<void> {
        await this.recording
        this.stopped = null
    }

    run(repository: GitRepository, direction: UndoDirection): Promise<UndoOutcome> {
        return this.enqueue(() => this.runNow(repository, direction))
    }

    private async runNow(repository: GitRepository, direction: UndoDirection): Promise<UndoOutcome> {
        const [entries, otherEntries] =
            direction === 'undo' ? [this.undoEntries, this.redoEntries] : [this.redoEntries, this.undoEntries]
        const entry = entries.at(-1)
        if (entry === undefined) return { kind: 'nothing-to-do' }
        const { label } = entry
        if (await hasBisect(repository)) {
            return { kind: 'refused', label, reason: 'a bisect runs', historyCleared: false }
        }

        let now: Checkpoint
        try {
            now = await readCheckpoint(repository, entry.scope)
        } catch {
            return { kind: 'refused', label, reason: 'resolve the conflicts first', historyCleared: false }
        }
        const restore = restoreOf(entry, direction)
        const reason = await refusalReason(repository, now, restore, entry.difference)
        if (reason !== null) {
            this.undoEntries = []
            this.redoEntries = []
            return { kind: 'refused', label, reason, historyCleared: true }
        }

        const actions = planRestore(entry, direction, await missingUpstreamsOf(repository, restore))
        const records: CommandRecord[] = []
        for (const action of actions) {
            const record = await runAction(repository, action)
            records.push(record)
            if (record.exitCode !== 0) {
                this.undoEntries = []
                this.redoEntries = []
                return { kind: 'failed', label, records }
            }
        }
        entries.pop()
        otherEntries.push(entry)
        return { kind: 'done', label, records, commitMessage: entry.commitMessage }
    }

    private async add(
        repository: GitRepository,
        {
            label,
            scope,
            commitMessage,
            before
        }: Pick<RecordOptions, 'label' | 'scope' | 'commitMessage'> & { before: Checkpoint },
        clearCount: number
    ): Promise<void> {
        const after = await this.readQuietly(repository, scope, label)
        if (after === null) return
        let entry: UndoEntry
        try {
            const difference = await differenceOf(repository, before, after)
            if (isEmptyDifference(difference)) return
            entry = { label, scope, before, after, difference, commitMessage: commitMessage ?? null }
        } catch (error) {
            reportGitWarning(`Couldn't record ${label} for Undo: ${String(error)}`)
            return
        }
        if (this.clearCount !== clearCount) return
        this.undoEntries = [...this.undoEntries, entry].slice(-MAX_ENTRIES)
        this.redoEntries = []
    }

    private async readQuietly(
        repository: GitRepository,
        scope: CheckpointScope,
        label: string
    ): Promise<Checkpoint | null> {
        try {
            // A bisect moves HEAD until it ends, so nothing done during one is recorded.
            if (await hasBisect(repository)) return null
            return await readCheckpoint(repository, scope)
        } catch (error) {
            reportGitWarning(`Couldn't record ${label} for Undo: ${String(error)}`)
            return null
        }
    }

    private stepOf(entry: UndoEntry | undefined, direction: UndoDirection): UndoStep | null {
        if (entry === undefined) return null
        return {
            label: entry.label,
            commands: planRestore(entry, direction).map((action) =>
                formatCommand(action.typedArguments, action.environment)
            )
        }
    }

    private enqueue<Result>(task: () => Promise<Result>): Promise<Result> {
        const result = this.queue.then(task)
        this.queue = result.catch(() => undefined)
        return result
    }

    // Returns `result` as soon as `task` resolves. The queue stays busy until `finish` has run.
    private enqueueRecording<Result>(
        task: () => Promise<{ result: Result; finish: () => Promise<void> }>
    ): Promise<Result> {
        const ran = this.queue.then(task)
        const recording = ran.then(({ finish }) => finish()).catch(() => undefined)
        this.queue = recording
        this.recording = recording
        return ran.then(({ result }) => result)
    }
}
