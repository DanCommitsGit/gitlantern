import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

/** A file in the git folder without surrounding whitespace, or null when it can't be read. */
export async function readGitFile(gitFolder: string, name: string): Promise<string | null> {
    try {
        return (await readFile(join(gitFolder, name), 'utf8')).trim()
    } catch {
        return null
    }
}
