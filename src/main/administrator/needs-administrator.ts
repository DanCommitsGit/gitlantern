import { access, constants, open } from 'node:fs/promises'
import { dirname } from 'node:path'

async function isAllowed(path: string, mode: number): Promise<boolean> {
    return access(path, mode).then(
        () => true,
        () => false
    )
}

/**
 * True when changing the file looks like it takes an administrator. Git replaces a file with a new one, so on macOS
 * and Linux the folder has to be writable too.
 */
export async function needsAdministrator(
    path: string,
    platform: NodeJS.Platform = process.platform
): Promise<boolean> {
    const isFolderLocked = (): Promise<boolean> =>
        isAllowed(dirname(path), constants.W_OK).then((isWritable) => !isWritable)
    try {
        await (await open(path, 'r+')).close()
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return true
        return platform === 'win32' || isFolderLocked()
    }
    return platform !== 'win32' && isFolderLocked()
}
