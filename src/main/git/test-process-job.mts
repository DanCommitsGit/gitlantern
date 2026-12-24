// Vitest setup file. Vitest ends each test worker by killing it, and on Windows a process killed while it is starting
// a program leaves that program suspended for good. Each worker therefore joins a job object, so everything the worker
// started ends when the worker does.

const EXTENDED_LIMIT_INFORMATION_CLASS = 9
const EXTENDED_LIMIT_INFORMATION_BYTES = 144
const LIMIT_FLAGS_OFFSET = 16
const KILL_ON_JOB_CLOSE = 0x2000

if (process.platform === 'win32') {
    const koffi = await import('koffi')
    const kernel32 = koffi.load('kernel32.dll')
    const createJob = kernel32.func('void * __stdcall CreateJobObjectW(void *attributes, str16 name)')
    const setJobInformation = kernel32.func(
        'int __stdcall SetInformationJobObject(void *job, int informationClass, void *information, uint32_t length)'
    )
    const assignToJob = kernel32.func('int __stdcall AssignProcessToJobObject(void *job, void *process)')
    const getCurrentProcess = kernel32.func('void * __stdcall GetCurrentProcess()')

    const limits = Buffer.alloc(EXTENDED_LIMIT_INFORMATION_BYTES)
    limits.writeUInt32LE(KILL_ON_JOB_CLOSE, LIMIT_FLAGS_OFFSET)
    // The handle stays open until the process ends, which is what closes the job.
    const job = createJob(null, null)
    if (
        job === null ||
        setJobInformation(job, EXTENDED_LIMIT_INFORMATION_CLASS, limits, limits.length) === 0 ||
        assignToJob(job, getCurrentProcess()) === 0
    ) {
        throw new Error("Couldn't put the test worker in a job object")
    }
}

export {}
