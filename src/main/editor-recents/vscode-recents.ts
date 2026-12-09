import { existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const RECENT_LIST_KEY = 'history.recentlyOpenedPathsList'

/** The local folders in VS Code's stored recent list, most recent first. Remote folders, workspaces and files are left out. */
export function vsCodeFoldersOf(storedList: string): string[] {
    const { entries } = JSON.parse(storedList) as { entries?: unknown }
    if (!Array.isArray(entries)) return []
    return entries.flatMap((entry: unknown) => {
        if (typeof entry !== 'object' || entry === null) return []
        const { folderUri, remoteAuthority } = entry as Record<string, unknown>
        if (typeof folderUri !== 'string' || !folderUri.startsWith('file:') || remoteAuthority !== undefined)
            return []
        try {
            return [fileURLToPath(folderUri)]
        } catch {
            // A path from another system, such as a Windows path on macOS.
            return []
        }
    })
}

/**
 * Reads the recent list from the first of `databasePaths` that holds it. VS Code keeps these databases in WAL mode,
 * so a read-only connection doesn't block it from writing.
 */
export function readVsCodeFolders(databasePaths: string[]): string[] {
    for (const databasePath of databasePaths) {
        if (!existsSync(databasePath)) continue
        const database = new DatabaseSync(databasePath, { readOnly: true })
        try {
            const row = database.prepare('SELECT value FROM ItemTable WHERE key = ?').get(RECENT_LIST_KEY)
            if (typeof row?.value === 'string') return vsCodeFoldersOf(row.value)
        } finally {
            database.close()
        }
    }
    return []
}
