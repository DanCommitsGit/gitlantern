import type { JumpListItem } from 'electron'
import { win32 } from 'node:path'

export const MAX_RECENT_MENU_ITEMS = 10
const MAX_DESCRIPTION_LENGTH = 260

// A drive root's closing backslash escapes the quote, which launchFolderOf undoes.
function folderArgument(repositoryPath: string): string {
    return `"${repositoryPath}"`
}

// The repositories of `paths` that the user removed from the jump list, going by the arguments of the removed items.
function removedFromJumpList(paths: readonly string[], removedArguments: readonly string[]): string[] {
    return paths.filter((path) => removedArguments.includes(folderArgument(path)))
}

/**
 * The recent repositories to take off the recent list because the user removed them from the jump list. A repository
 * that is open in a window stays.
 */
export function repositoriesToForget(
    recentPaths: readonly string[],
    removedArguments: readonly string[],
    openPaths: readonly string[]
): string[] {
    return removedFromJumpList(recentPaths, removedArguments).filter((path) => !openPaths.includes(path))
}

/**
 * The jump list items for `paths`, most recent first, that start `program` on the repository. An item whose arguments
 * are in `removedArguments` is left out, because Windows refuses a category that has one.
 */
export function jumpListItems(
    paths: readonly string[],
    removedArguments: readonly string[],
    program: string
): JumpListItem[] {
    const removed = new Set(removedFromJumpList(paths, removedArguments))
    return paths
        .filter((path) => !removed.has(path))
        .slice(0, MAX_RECENT_MENU_ITEMS)
        .map((path) => ({
            type: 'task',
            title: win32.basename(path) || path,
            args: folderArgument(path),
            program,
            iconPath: program,
            iconIndex: 0,
            ...(path.length > MAX_DESCRIPTION_LENGTH ? {} : { description: path })
        }))
}
