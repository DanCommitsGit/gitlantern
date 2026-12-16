import type { CommandRecord } from '../../shared/command-record'
import type { PushOutcome, PushTarget } from '../../shared/push-outcome'
import { logError } from '../log'

interface RunningPushes {
    count: number
    outcome: PushOutcome | null
}

function failureOf(record: CommandRecord): string | null {
    return record.exitCode === 0 ? null : record.output || `${record.typedCommand} failed`
}

/** Counts the pushes running in each window. `onFinish` runs when a window's last running push ends. */
export class PushTracker {
    private readonly running = new Map<number, RunningPushes>()

    constructor(private readonly onFinish: (windowId: number, outcome: PushOutcome) => void) {}

    isPushing(windowId: number): boolean {
        return this.running.has(windowId)
    }

    hasPushes(): boolean {
        return this.running.size > 0
    }

    /**
     * Runs `push`, which resolves to the commands it ran, and counts it as running from the moment this is called.
     * A push whose last command failed, or that threw, is a failed push. When pushes overlap, a failure is the outcome.
     */
    async run(
        windowId: number,
        readTarget: () => Promise<PushTarget>,
        push: () => Promise<CommandRecord[]>
    ): Promise<CommandRecord[]> {
        const pushes = this.running.get(windowId) ?? { count: 0, outcome: null }
        pushes.count++
        this.running.set(windowId, pushes)

        let target: PushTarget = { repositoryPath: '', subject: null, remote: null }
        try {
            target = await readTarget()
            const records = await push()
            this.finish(windowId, pushes, { target, failure: failureOf(records[records.length - 1]) })
            return records
        } catch (error) {
            const failure = error instanceof Error ? error.message : String(error)
            this.finish(windowId, pushes, { target, failure })
            throw error
        }
    }

    private finish(windowId: number, pushes: RunningPushes, outcome: PushOutcome): void {
        if (pushes.outcome === null || pushes.outcome.failure === null) pushes.outcome = outcome
        if (--pushes.count > 0) return
        this.running.delete(windowId)
        try {
            this.onFinish(windowId, pushes.outcome)
        } catch (error) {
            logError('Could not report a finished push', error)
        }
    }
}
