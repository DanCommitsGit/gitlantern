import { execFile } from 'node:child_process'
import { windowsPowerShellPath } from '../administrator/windows'

const PROGRAM_PATH_VARIABLE = 'GITLANTERN_PROGRAM_PATH'
const TIMEOUT_MILLISECONDS = 15_000

// Where installers list what they installed, for every user and for this one.
const UNINSTALL_KEYS = [
    'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
    'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
    'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
]

// PowerShell prints UTF-8, so a path with letters outside the system's code page comes through whole.
function readPowerShell(script: string, environment: Record<string, string> = {}): Promise<string> {
    return new Promise((resolve, reject) => {
        execFile(
            windowsPowerShellPath(),
            [
                '-NoProfile',
                '-NonInteractive',
                '-Command',
                `[Console]::OutputEncoding = [Text.Encoding]::UTF8; ${script}`
            ],
            { timeout: TIMEOUT_MILLISECONDS, windowsHide: true, env: { ...process.env, ...environment } },
            (error, output) => (error ? reject(error) : resolve(output))
        )
    })
}

/** The paths of the programs that installed apps show as their icon, such as "C:\...\Code.exe". */
export function programPathsOf(iconLines: string): string[] {
    return iconLines
        .split(/\r?\n/)
        .map((line) =>
            line
                .trim()
                .replace(/,-?\d+$/, '')
                .replaceAll('"', '')
        )
        .filter((path) => path.toLowerCase().endsWith('.exe'))
}

export async function readInstalledProgramPaths(): Promise<string[]> {
    const keys = UNINSTALL_KEYS.map((key) => `'${key}'`).join(',')
    return programPathsOf(
        await readPowerShell(
            `Get-ItemProperty ${keys} -ErrorAction SilentlyContinue | ForEach-Object { $_.DisplayIcon }`
        )
    )
}

/** The name a program gives itself, such as "Sublime Text", or null when it gives none. */
export async function readProgramDescription(programPath: string): Promise<string | null> {
    const output = await readPowerShell(
        `(Get-Item -LiteralPath $env:${PROGRAM_PATH_VARIABLE}).VersionInfo.FileDescription`,
        { [PROGRAM_PATH_VARIABLE]: programPath }
    )
    return output.trim() || null
}
