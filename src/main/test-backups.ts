import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

/** The contents of each backup of `fileName` in `folder`, oldest first. */
export async function readBackups(folder: string, fileName: string): Promise<string[]> {
    const backupNames = (await readdir(folder))
        .filter((name) => name.startsWith(`${fileName}.`) && name.endsWith('.bak'))
        .sort()
    return Promise.all(backupNames.map((name) => readFile(join(folder, name), 'utf8')))
}
