import { createHash } from 'node:crypto'
import { chmod, mkdir, readdir, rm, rmdir, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export const VERSION_COPY_DAYS = 7

const DAY_MS = 24 * 60 * 60 * 1000

/** The copy's file name: the file's name with the short commit hash before its extension, such as app.a1b2c3d.ts. */
export function versionCopyName(path: string, shortHash: string): string {
    const name = path.slice(path.lastIndexOf('/') + 1)
    const dot = name.lastIndexOf('.')
    return dot > 0 ? `${name.slice(0, dot)}.${shortHash}${name.slice(dot)}` : `${name}.${shortHash}`
}

/**
 * Writes `contents` as a read-only copy under `folder` and returns the copy's full path. Files with the
 * same name in different folders get separate subfolders. A copy that is already there is kept as it is.
 */
export async function writeVersionCopy(
    folder: string,
    path: string,
    shortHash: string,
    contents: Buffer
): Promise<string> {
    const subfolder = join(folder, createHash('sha1').update(path).digest('hex').slice(0, 8))
    const copyPath = join(subfolder, versionCopyName(path, shortHash))
    await mkdir(subfolder, { recursive: true })
    try {
        await writeFile(copyPath, contents, { flag: 'wx', mode: 0o444 })
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    }
    return copyPath
}

/** Deletes copies under `folder` written more than VERSION_COPY_DAYS days before `now`, and the folders left empty. */
export async function removeOldVersionCopies(folder: string, now: number): Promise<void> {
    let subfolders: string[]
    try {
        subfolders = await readdir(folder)
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
        throw error
    }
    for (const subfolder of subfolders) {
        const subfolderPath = join(folder, subfolder)
        const names = await readdir(subfolderPath)
        let keptCount = 0
        for (const name of names) {
            const copyPath = join(subfolderPath, name)
            if (now - (await stat(copyPath)).mtimeMs < VERSION_COPY_DAYS * DAY_MS) {
                keptCount++
                continue
            }
            // Windows refuses to delete a read-only file.
            await chmod(copyPath, 0o644)
            await rm(copyPath, { force: true })
        }
        if (keptCount === 0) await rmdir(subfolderPath)
    }
}
