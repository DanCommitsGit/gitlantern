import { watch, type FSWatcher } from 'node:fs'
import { isAbsolute, relative, sep } from 'node:path'

export interface WatchTiming {
    /** How long changes have to stop before they are reported. */
    quietMilliseconds: number
    /** The shortest time between two reports. */
    minimumGapMilliseconds: number
}

const DEFAULT_TIMING: WatchTiming = { quietMilliseconds: 500, minimumGapMilliseconds: 1000 }

// Git creates and removes index.lock around every command that writes the index, without changing anything shown.
const IGNORED_FILE_NAME = /(^|[\\/])index\.lock$/

function isInsideFolder(path: string, folder: string): boolean {
    const pathFromFolder = relative(folder, path)
    return (
        pathFromFolder === '' ||
        (pathFromFolder !== '..' && !pathFromFolder.startsWith(`..${sep}`) && !isAbsolute(pathFromFolder))
    )
}

/** The folders that no other folder in the list contains, so watching each recursively covers them all once. */
export function outermostFolders(folders: string[]): string[] {
    return folders.filter((folder, index) =>
        folders.every((other, otherIndex) => {
            if (otherIndex === index || !isInsideFolder(folder, other)) return true
            // Of two equal folders, the first is kept.
            return isInsideFolder(other, folder) && otherIndex > index
        })
    )
}

/**
 * Watches each folder and everything in it, and calls `onChange` once changes stop. Returns a function that stops
 * the watching.
 */
export function watchFolders(
    folders: string[],
    onChange: () => void,
    onError: (error: unknown) => void,
    timing: WatchTiming = DEFAULT_TIMING
): () => void {
    let reportTimer: NodeJS.Timeout | undefined
    let lastReportedAt = -Infinity

    function report(): void {
        const wait = lastReportedAt + timing.minimumGapMilliseconds - Date.now()
        if (wait > 0) {
            reportTimer = setTimeout(report, wait)
            return
        }
        reportTimer = undefined
        lastReportedAt = Date.now()
        onChange()
    }

    function noteChange(_eventType: string, fileName: string | null): void {
        if (fileName !== null && IGNORED_FILE_NAME.test(fileName)) return
        clearTimeout(reportTimer)
        reportTimer = setTimeout(report, timing.quietMilliseconds)
    }

    const watchers: FSWatcher[] = []
    for (const folder of outermostFolders(folders)) {
        try {
            const watcher = watch(folder, { recursive: true, persistent: false }, noteChange)
            watcher.on('error', onError)
            watchers.push(watcher)
        } catch (error) {
            onError(error)
        }
    }

    return () => {
        clearTimeout(reportTimer)
        for (const watcher of watchers) watcher.close()
    }
}
