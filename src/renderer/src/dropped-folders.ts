export const MAX_DROPPED_FOLDERS = 5

/** The first MAX_DROPPED_FOLDERS non-empty paths, and whether any were left out. */
export function foldersToOpen(paths: readonly string[]): { folders: string[]; isTruncated: boolean } {
    const pathsOnDisk = paths.filter((path) => path !== '')
    return {
        folders: pathsOnDisk.slice(0, MAX_DROPPED_FOLDERS),
        isTruncated: pathsOnDisk.length > MAX_DROPPED_FOLDERS
    }
}
