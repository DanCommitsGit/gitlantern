import { execFileSync } from 'node:child_process'

export interface NamedProcess {
    processId: number
    name: string
}

/** The processes of any program whose command line contains `text`. */
export function processesWith(text: string): NamedProcess[] {
    const isWindows = process.platform === 'win32'
    const output = isWindows
        ? execFileSync(
              'powershell.exe',
              [
                  '-NoProfile',
                  '-Command',
                  // The query's own command line holds the text too.
                  `Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -like '*${text}*' } | ForEach-Object { "$($_.ProcessId) $($_.Name)" }`
              ],
              { encoding: 'utf8' }
          )
        : execFileSync('ps', ['-A', '-o', 'pid=', '-o', 'args='], { encoding: 'utf8' })
    return output
        .split(/\r?\n/)
        .filter((line) => isWindows || line.includes(text))
        .map((line) => line.trim().split(/\s+/))
        .filter(([processId]) => processId !== '')
        .map(([processId, name]) => ({ processId: Number(processId), name: name! }))
}
