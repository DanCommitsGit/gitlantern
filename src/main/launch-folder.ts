import { statSync } from 'node:fs'
import { isAbsolute } from 'node:path'

/**
 * The folder GitLantern was started with, such as the one the Windows Explorer menu entry passes, or null when the
 * arguments name no folder that exists. `args` are the arguments after the program, and after the script in dev.
 */
export function launchFolderOf(args: readonly string[]): string | null {
    const argument = args.find((value) => !value.startsWith('-'))
    if (argument === undefined) return null

    // Explorer passes a drive root as "C:\", where the backslash escapes the closing quote, so it arrives as C:".
    const folder = argument.endsWith('"') ? `${argument.slice(0, -1)}\\` : argument
    if (!isAbsolute(folder)) return null
    try {
        return statSync(folder).isDirectory() ? folder : null
    } catch {
        return null
    }
}

/** The folder a second launch of GitLantern passed in its single-instance lock data, or null when it passed none. */
export function folderOfLaunchData(data: unknown): string | null {
    if (typeof data !== 'object' || data === null || !('launchFolder' in data)) return null
    const { launchFolder } = data
    return typeof launchFolder === 'string' ? launchFolderOf([launchFolder]) : null
}
