import { execFileSync } from 'node:child_process'

export interface GitProcess {
    processId: number
    /** Empty for a git that was left suspended before it ran. */
    programPath: string
}

/** The git processes whose command line contains `text`. Windows only. */
export function gitProcessesNaming(text: string): GitProcess[] {
    const script = `Get-CimInstance Win32_Process -Filter "Name='git.exe'" |
        Where-Object { $_.CommandLine -like '*${text}*' } | ForEach-Object { "$($_.ProcessId)|$($_.ExecutablePath)" }`
    const output = execFileSync('powershell.exe', ['-NoProfile', '-Command', script], { encoding: 'utf8' })
    return output
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
            const [processId, programPath] = line.split('|')
            return { processId: Number(processId), programPath: programPath! }
        })
}

export function endProcesses(processes: GitProcess[]): void {
    for (const { processId } of processes) {
        try {
            process.kill(processId)
        } catch (error) {
            // The process ended after it was listed.
            if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error
        }
    }
}
