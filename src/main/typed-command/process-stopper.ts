import type { ResultPromise } from 'execa'
import type { WindowsJobs } from '../git/windows-jobs'

const FORCE_KILL_MILLISECONDS = 3000

function signalGroup(processId: number, signal: NodeJS.Signals | 0): boolean {
    try {
        return process.kill(-processId, signal)
    } catch {
        // No process of the group is left.
        return false
    }
}

export interface ProcessStopper {
    /** Ends the process and everything it started. */
    end(): void
    /** True once none of them runs. Stays false where that can't be told. */
    haveAllEnded(): boolean
}

/** Call in the same tick as the start of `subprocess`, which must be detached. */
export function createProcessStopper(subprocess: ResultPromise, jobs: WindowsJobs | null): ProcessStopper {
    const processId = subprocess.pid
    if (processId === undefined) return { end: () => {}, haveAllEnded: () => true }
    if (process.platform !== 'win32') {
        return {
            end: () => {
                if (!signalGroup(processId, 'SIGTERM')) return
                setTimeout(() => {
                    if (signalGroup(processId, 0)) signalGroup(processId, 'SIGKILL')
                }, FORCE_KILL_MILLISECONDS)
            },
            haveAllEnded: () => !signalGroup(processId, 0)
        }
    }
    const jobName = `Local\\GitLantern-typed-${process.pid}-${processId}-${Date.now()}`
    // Node holds a handle to the process it just started, so no other program can have this id. Infinity skips
    // the start time check, which would refuse the process whenever Date.now() lags behind Windows' clock.
    const isInJob = jobs?.add(jobName, processId, Infinity) ?? false
    return {
        end: () => {
            // Without a job, execa ends the process and its descendants.
            if (!isInJob || !jobs?.end(jobName)) subprocess.kill()
        },
        // A job can be found by its name while one of its processes runs.
        haveAllEnded: () => isInJob && jobs !== null && !jobs.has(jobName)
    }
}
