import { existsSync } from 'node:fs'
import { appendFile, readFile } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'

/** The full path of `relativePath` in `folder`. Throws unless the path is inside the folder. */
export function resolveInsideFolder(folder: string, relativePath: string): string {
    const fullPath = resolve(folder, relativePath)
    const fromFolder = relative(folder, fullPath)
    if (
        fromFolder === '' ||
        fromFolder === '..' ||
        fromFolder.startsWith(`..${sep}`) ||
        isAbsolute(fromFolder)
    ) {
        throw new Error(`${relativePath} isn't inside the repository`)
    }
    return fullPath
}

/** The paths in `relativePaths` that are files or folders in `folder` now. */
export function existingPaths(folder: string, relativePaths: string[]): string[] {
    return relativePaths.filter((relativePath) => existsSync(resolveInsideFolder(folder, relativePath)))
}

/** Adds `line` on a line of its own at the end of the .gitignore in `folder`, creating the file if needed. */
export async function appendToGitignore(folder: string, line: string): Promise<void> {
    const gitignorePath = join(folder, '.gitignore')
    let contents = ''
    try {
        contents = await readFile(gitignorePath, 'utf8')
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    const lineBreak = contents === '' || contents.endsWith('\n') ? '' : '\n'
    await appendFile(gitignorePath, `${lineBreak}${line}\n`)
}
