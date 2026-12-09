import { existsSync, readdirSync } from 'node:fs'
import { basename, dirname, join, normalize } from 'node:path'
import {
    EDITOR_IDS,
    EDITORS,
    type EditorId,
    type EditorRecents,
    type EditorRepository
} from '../../shared/editor-recents'
import { readJetBrainsFolders } from './jetbrains-recents'
import { readVsCodeFolders } from './vscode-recents'

// JetBrains IDEs keep their settings in a folder named after the product and version, such as IdeaIC2023.2.
const JETBRAINS_PRODUCTS = new Map<string, EditorId>([
    ['AndroidStudio', 'android-studio'],
    ['AndroidStudioPreview', 'android-studio'],
    ['IntelliJIdea', 'intellij-idea'],
    ['IdeaIC', 'intellij-idea'],
    ['PyCharm', 'pycharm'],
    ['PyCharmCE', 'pycharm'],
    ['WebStorm', 'webstorm'],
    ['PhpStorm', 'phpstorm'],
    ['CLion', 'clion'],
    ['GoLand', 'goland'],
    ['RubyMine', 'rubymine'],
    ['RustRover', 'rustrover'],
    ['DataGrip', 'datagrip']
])

export interface InstalledEditor {
    id: EditorId
    /** The folders recently opened in the editor, most recent first. */
    readFolders(): string[]
}

/** The editors with a recent-projects file under `appDataPath` or `homePath`, in the order of `EDITORS`. */
export function findInstalledEditors(appDataPath: string, homePath: string): InstalledEditor[] {
    const editors: InstalledEditor[] = []

    // VS Code moved the list from its own folder to the shared one, so older versions have it in the second.
    const vsCodeDatabases = [
        join(homePath, '.vscode-shared', 'sharedStorage', 'state.vscdb'),
        join(appDataPath, 'Code', 'User', 'globalStorage', 'state.vscdb')
    ]
    if (vsCodeDatabases.some((database) => existsSync(database))) {
        editors.push({ id: 'vscode', readFolders: () => readVsCodeFolders(vsCodeDatabases) })
    }

    const jetBrainsFiles = new Map<EditorId, string[]>()
    for (const vendor of ['Google', 'JetBrains']) {
        const vendorFolder = join(appDataPath, vendor)
        if (!existsSync(vendorFolder)) continue
        for (const folder of readdirSync(vendorFolder)) {
            const id = JETBRAINS_PRODUCTS.get(/^([A-Za-z]+)\d/.exec(folder)?.[1] ?? '')
            const file = join(vendorFolder, folder, 'options', 'recentProjects.xml')
            if (id !== undefined && existsSync(file))
                jetBrainsFiles.set(id, [...(jetBrainsFiles.get(id) ?? []), file])
        }
    }
    for (const [id, files] of jetBrainsFiles) {
        editors.push({ id, readFolders: () => readJetBrainsFolders(files, homePath) })
    }

    return editors.sort((first, second) => EDITOR_IDS.indexOf(first.id) - EDITOR_IDS.indexOf(second.id))
}

function withUpperDriveLetter(path: string): string {
    return path.replace(/^[a-z](?=:)/, (letter) => letter.toUpperCase())
}

/** The path with its case dropped on Windows, so two paths can be compared. */
function comparablePath(path: string): string {
    return process.platform === 'win32' ? path.toLowerCase() : path
}

/** The top folder of the repository `folder` is in, found the way git finds it, or null when there is none. */
function repositoryRootOf(folder: string): string | null {
    if (!existsSync(folder)) return null
    for (let current = withUpperDriveLetter(normalize(folder)); ; current = dirname(current)) {
        if (existsSync(join(current, '.git'))) return current
        if (dirname(current) === current) return null
    }
}

export interface EditorRecentsOptions {
    /** Editors listed without reading their files. */
    hiddenEditors: readonly EditorId[]
    /** Repositories to leave out, such as those already in GitLantern's own recent list. */
    excludedPaths: readonly string[]
    /** The most repositories to list for each editor. */
    limit: number
    onReadFailure(id: EditorId, error: unknown): void
}

/** Each editor with the git repositories recently opened in it. A hidden editor, or one whose file can't be read, has none. */
export function editorRecentsOf(editors: InstalledEditor[], options: EditorRecentsOptions): EditorRecents[] {
    return editors.map(({ id, readFolders }) => {
        const repositories: EditorRepository[] = []
        if (!options.hiddenEditors.includes(id)) {
            try {
                const listed = new Set(options.excludedPaths.map(comparablePath))
                for (const folder of readFolders()) {
                    if (repositories.length === options.limit) break
                    const root = repositoryRootOf(folder)
                    if (root === null || listed.has(comparablePath(root))) continue
                    listed.add(comparablePath(root))
                    repositories.push({ path: root, name: basename(root) })
                }
            } catch (error) {
                options.onReadFailure(id, error)
            }
        }
        return { id, name: EDITORS[id], repositories }
    })
}
