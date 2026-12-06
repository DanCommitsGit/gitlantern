import { execFile } from 'node:child_process'
import { win32 } from 'node:path'
import { promisify } from 'node:util'
import { INSTALLER_GUID } from './app-id'

const runFile = promisify(execFile)

/** Reads the InstallLocation value from the output of `reg query`, or null when the output has none. */
export function readInstallLocation(regOutput: string): string | null {
    return /^\s*InstallLocation\s+REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/m.exec(regOutput)?.[1] ?? null
}

function isSameWindowsFolder(first: string, second: string): boolean {
    return win32.resolve(first).toLowerCase() === win32.resolve(second).toLowerCase()
}

/**
 * True when the Windows installer put this copy of GitLantern in place for all users. Installing an update
 * then asks for administrator permission.
 */
export async function isInstalledForAllUsers(): Promise<boolean> {
    if (process.platform !== 'win32') return false
    // The full path, so a reg.exe in the current folder can't run instead.
    const regPath = win32.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'reg.exe')
    try {
        const { stdout } = await runFile(regPath, [
            'query',
            `HKLM\\Software\\${INSTALLER_GUID}`,
            '/v',
            'InstallLocation',
            '/reg:64'
        ])
        const installLocation = readInstallLocation(stdout)
        return (
            installLocation !== null && isSameWindowsFolder(installLocation, win32.dirname(process.execPath))
        )
    } catch {
        // reg exits with an error when the key doesn't exist, which is the case for installs for one user.
        return false
    }
}
