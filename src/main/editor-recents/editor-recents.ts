import { existsSync, readdirSync } from 'node:fs'
import { access } from 'node:fs/promises'
import { basename, dirname, join, normalize } from 'node:path'
import {
    EDITOR_IDS,
    EDITORS,
    type EditorId,
    type EditorRecents,
    type EditorRepository
} from '../../shared/editor-recents'
import { readGitHubDesktopPaths } from './github-desktop-recents'
import { readJetBrainsFolders } from './jetbrains-recents'
import { readVisualStudioPaths } from './visual-studio-recents'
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

export interface UserFolders {
    /** Where apps keep settings that roam with the user, such as `%APPDATA%` on Windows. */
    appDataPath: string
    /** `%LOCALAPPDATA%` on Windows. Nothing is found under it on other systems. */
    localAppDataPath: string
    homePath: string
}

export interface InstalledEditor {
    id: EditorId
    /** The folders, or files such as a Visual Studio solution, recently opened in the editor, most recent first. */
    readPaths(): string[]
}

/** The names of the entries in `folder`, or none when it can't be read. */
function namesIn(folder: string): string[] {
    try {
        return readdirSync(folder)
    } catch {
        return []
    }
}

/** The editors with a recent-projects file in the user's folders, in the order of `EDITORS`. */
export function findInstalledEditors({
    appDataPath,
    localAppDataPath,
    homePath
}: UserFolders): InstalledEditor[] {
    const editors: InstalledEditor[] = []

    // VS Code moved the list from its own folder to the shared one, so older versions have it in the second.
    const vsCodeDatabases = [
        join(homePath, '.vscode-shared', 'sharedStorage', 'state.vscdb'),
        join(appDataPath, 'Code', 'User', 'globalStorage', 'state.vscdb')
    ]
    if (vsCodeDatabases.some((database) => existsSync(database))) {
        editors.push({ id: 'vscode', readPaths: () => readVsCodeFolders(vsCodeDatabases) })
    }

    const jetBrainsFiles = new Map<EditorId, string[]>()
    for (const vendor of ['Google', 'JetBrains']) {
        const vendorFolder = join(appDataPath, vendor)
        for (const folder of namesIn(vendorFolder)) {
            const id = JETBRAINS_PRODUCTS.get(/^([A-Za-z]+)\d/.exec(folder)?.[1] ?? '')
            const file = join(vendorFolder, folder, 'options', 'recentProjects.xml')
            if (id !== undefined && existsSync(file))
                jetBrainsFiles.set(id, [...(jetBrainsFiles.get(id) ?? []), file])
        }
    }
    for (const [id, files] of jetBrainsFiles) {
        editors.push({ id, readPaths: () => readJetBrainsFolders(files, homePath) })
    }

    // Each installed version, such as 17.0_01568423, has a folder. Folders ending in Exp belong to extension test instances.
    const visualStudioFolder = join(localAppDataPath, 'Microsoft', 'VisualStudio')
    const visualStudioFiles = namesIn(visualStudioFolder)
        .filter((folder) => /^\d+\.\d+_[0-9a-f]+$/i.test(folder))
        .map((folder) => join(visualStudioFolder, folder, 'ApplicationPrivateSettings.xml'))
        .filter((file) => existsSync(file))
    if (visualStudioFiles.length > 0) {
        editors.push({ id: 'visual-studio', readPaths: () => readVisualStudioPaths(visualStudioFiles) })
    }

    const gitHubDesktopFolder = join(appDataPath, 'GitHub Desktop')
    if (existsSync(join(gitHubDesktopFolder, 'IndexedDB'))) {
        editors.push({ id: 'github-desktop', readPaths: () => readGitHubDesktopPaths(gitHubDesktopFolder) })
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

async function exists(path: string): Promise<boolean> {
    return access(path).then(
        () => true,
        () => false
    )
}

/**
 * The top folder of the repository that `path`, a folder or file, is in, found the way git finds it, or null when
 * there is none. Asynchronous because a path on a disconnected network drive can take many seconds to check.
 */
async function repositoryRootOf(path: string): Promise<string | null> {
    if (!(await exists(path))) return null
    for (let current = withUpperDriveLetter(normalize(path)); ; current = dirname(current)) {
        if (await exists(join(current, '.git'))) return current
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
export async function editorRecentsOf(
    editors: InstalledEditor[],
    options: EditorRecentsOptions
): Promise<EditorRecents[]> {
    return Promise.all(
        editors.map(async ({ id, readPaths }) => {
            const repositories: EditorRepository[] = []
            if (!options.hiddenEditors.includes(id)) {
                try {
                    const listed = new Set(options.excludedPaths.map(comparablePath))
                    for (const path of readPaths()) {
                        if (repositories.length === options.limit) break
                        const root = await repositoryRootOf(path)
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
    )
}
