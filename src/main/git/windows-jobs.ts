// Windows job objects: named groups of processes. A process that a member starts joins the group, so ending the
// group ends them all. A job keeps its name only while a handle to it is open, so each added process is given one,
// and the job can be found by name for as long as that process runs.
import { reportGitWarning } from './git-reports'

const PROCESS_TERMINATE = 0x1
const PROCESS_DUP_HANDLE = 0x40
const PROCESS_SET_QUOTA = 0x100
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
const JOB_OBJECT_QUERY = 0x4
const JOB_OBJECT_TERMINATE = 0x8
const DUPLICATE_SAME_ACCESS = 0x2

// A FILETIME counts units of 100 ns from 1601.
const FILETIME_UNITS_PER_MILLISECOND = 10_000n
const MILLISECONDS_FROM_1601_TO_1970 = 11_644_473_600_000n

export interface WindowsJobs {
    /**
     * Puts a process in the job, which is created if needed. Returns false when the process started after
     * `startedBefore` (milliseconds since 1970), as when Windows gave its id to a later program, or can't be added.
     */
    add(jobName: string, processId: number, startedBefore: number): boolean
    /** Whether a job with this name exists. */
    has(jobName: string): boolean
    /** Ends every process in the job. Returns false when there is no such job or it can't be ended. */
    end(jobName: string): boolean
}

async function createWindowsJobs(): Promise<WindowsJobs> {
    const koffi = await import('koffi')
    const kernel32 = koffi.load('kernel32.dll')
    const openProcess = kernel32.func(
        'void * __stdcall OpenProcess(uint32_t access, bool inherit, uint32_t id)'
    )
    const getProcessTimes = kernel32.func(
        'int __stdcall GetProcessTimes(void *process, void *created, void *exited, void *kernel, void *user)'
    )
    const createJob = kernel32.func('void * __stdcall CreateJobObjectW(void *attributes, str16 name)')
    const openJob = kernel32.func(
        'void * __stdcall OpenJobObjectW(uint32_t access, bool inherit, str16 name)'
    )
    const assignToJob = kernel32.func('int __stdcall AssignProcessToJobObject(void *job, void *process)')
    const terminateJob = kernel32.func('int __stdcall TerminateJobObject(void *job, uint32_t exitCode)')
    const getCurrentProcess = kernel32.func('void * __stdcall GetCurrentProcess()')
    const duplicateHandle = kernel32.func(
        'int __stdcall DuplicateHandle(void *fromProcess, void *handle, void *toProcess, void *copy, uint32_t access, bool inherit, uint32_t options)'
    )
    const closeHandle = kernel32.func('int __stdcall CloseHandle(void *handle)')

    function withJob(jobName: string, access: number, action: (job: bigint) => boolean): boolean {
        const job = openJob(access, false, jobName)
        if (job === null) return false
        try {
            return action(job)
        } finally {
            closeHandle(job)
        }
    }

    return {
        add(jobName, processId, startedBefore) {
            const access =
                PROCESS_SET_QUOTA | PROCESS_TERMINATE | PROCESS_DUP_HANDLE | PROCESS_QUERY_LIMITED_INFORMATION
            const processHandle = openProcess(access, false, processId)
            if (processHandle === null) return false
            try {
                const created = Buffer.alloc(8)
                const unusedTimes = [Buffer.alloc(8), Buffer.alloc(8), Buffer.alloc(8)]
                if (getProcessTimes(processHandle, created, ...unusedTimes) === 0) return false
                const createdMilliseconds =
                    created.readBigUInt64LE() / FILETIME_UNITS_PER_MILLISECOND -
                    MILLISECONDS_FROM_1601_TO_1970
                if (Number(createdMilliseconds) > startedBefore) return false
                const job = createJob(null, jobName)
                if (job === null) return false
                try {
                    if (assignToJob(job, processHandle) === 0) return false
                    const thisProcess = getCurrentProcess()
                    return (
                        duplicateHandle(
                            thisProcess,
                            job,
                            processHandle,
                            null,
                            0,
                            false,
                            DUPLICATE_SAME_ACCESS
                        ) !== 0
                    )
                } finally {
                    closeHandle(job)
                }
            } finally {
                closeHandle(processHandle)
            }
        },
        has: (jobName) => withJob(jobName, JOB_OBJECT_QUERY, () => true),
        end: (jobName) => withJob(jobName, JOB_OBJECT_TERMINATE, (job) => terminateJob(job, 1) !== 0)
    }
}

let windowsJobs: Promise<WindowsJobs | null> | undefined

/** Null outside Windows, and when Koffi can't be loaded. */
export function loadWindowsJobs(): Promise<WindowsJobs | null> {
    if (process.platform !== 'win32') return Promise.resolve(null)
    windowsJobs ??= createWindowsJobs().catch((error: unknown) => {
        reportGitWarning(`Couldn't load Koffi, so Stop command can miss programs: ${String(error)}`)
        return null
    })
    return windowsJobs
}
