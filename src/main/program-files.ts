import { stat } from 'node:fs/promises'
import { extname } from 'node:path'

// shortcut: this list of types that run when opened can't be complete; drop it once files open in an editor the user picks.
const PROGRAM_EXTENSIONS: Partial<Record<NodeJS.Platform, string[]>> = {
    win32: ['.lnk', '.url', '.hta', '.scr', '.msi', '.cpl', '.jar', '.reg'],
    darwin: ['.command', '.app', '.terminal', '.tool', '.workflow', '.pkg'],
    linux: ['.desktop']
}

/** True when the system would run the file, rather than show it, if asked to open it. */
export async function runsWhenOpened(
    fullPath: string,
    platform: NodeJS.Platform = process.platform,
    pathExtensions: string = process.env.PATHEXT ?? ''
): Promise<boolean> {
    if (platform !== 'win32' && ((await stat(fullPath)).mode & 0o111) !== 0) return true
    const extension = extname(fullPath).toLowerCase()
    const pathExtensionList = platform === 'win32' ? pathExtensions.toLowerCase().split(';') : []
    return (
        extension !== '' &&
        [...(PROGRAM_EXTENSIONS[platform] ?? []), ...pathExtensionList].includes(extension)
    )
}
