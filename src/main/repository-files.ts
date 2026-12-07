import { existsSync } from 'node:fs'
import { isAbsolute, relative, resolve, sep } from 'node:path'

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
