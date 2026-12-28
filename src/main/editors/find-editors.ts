import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { EDITOR_IDS, EDITORS, type EditorId } from '../../shared/editor-recents'
import { findOnPath } from '../find-on-path'
import { EDITOR_APPS, type EditorApp } from './editor-apps'
import { readInstalledProgramPaths } from './windows-programs'

export interface FoundEditor {
    id: EditorId
    name: string
    /** The program, or the app on macOS. */
    path: string
}

/** The path that opens `app`. On Windows, from `programPaths`. */
function pathOf(app: EditorApp, programPaths: readonly string[]): string | null {
    if (process.platform === 'win32') {
        for (const fileName of app.windows) {
            // The last in order is the newest of versions such as "2023.2" and "2024.1".
            const found = programPaths
                .filter((path) => basename(path).toLowerCase() === fileName && existsSync(path))
                .sort()
                .at(-1)
            if (found !== undefined) return found
        }
        return null
    }
    if (process.platform === 'darwin') {
        const folders = ['/Applications', join(homedir(), 'Applications')]
        const paths = app.macos.flatMap((name) => folders.map((folder) => join(folder, `${name}.app`)))
        return paths.find((path) => existsSync(path)) ?? null
    }
    return findOnPath(app.linux)
}

/** The editors installed on this computer, in the order of `EDITORS`. */
// shortcut: on Windows finds only editors listed as installed apps, not ones unpacked from a zip.
export async function findEditorPrograms(): Promise<FoundEditor[]> {
    const programPaths = process.platform === 'win32' ? await readInstalledProgramPaths() : []
    return EDITOR_IDS.flatMap((id) => {
        if (id === 'github-desktop') return []
        const path = pathOf(EDITOR_APPS[id], programPaths)
        return path === null ? [] : [{ id, name: EDITORS[id], path }]
    })
}
