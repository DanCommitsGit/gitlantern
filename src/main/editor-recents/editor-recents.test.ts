import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { editorRecentsOf, findInstalledEditors } from './editor-recents'
import { jetBrainsProjectsOf } from './jetbrains-recents'
import { visualStudioEntriesOf } from './visual-studio-recents'
import { vsCodeFoldersOf } from './vscode-recents'

function jetBrainsFile(projects: { key: string; activeAt: number }[]): string {
    const entries = projects.map(
        ({ key, activeAt }) =>
            `<entry key="${key}"><value><RecentProjectMetaInfo frameTitle="x">` +
            `<option name="activationTimestamp" value="${activeAt}" /></RecentProjectMetaInfo></value></entry>`
    )
    return `<application><component name="RecentProjectsManager"><option name="additionalInfo"><map>${entries.join('')}</map></option></component></application>`
}

describe('vsCodeFoldersOf', () => {
    it('keeps local folders in order and leaves out remote folders, workspaces and files', () => {
        const folder = join(tmpdir(), 'project')
        const storedList = JSON.stringify({
            entries: [
                { folderUri: 'vscode-remote://wsl%2BUbuntu/home/project', remoteAuthority: 'wsl+Ubuntu' },
                { folderUri: pathToFileURL(folder).href },
                { workspace: { id: '1', configPath: 'file:///a.code-workspace' } },
                { fileUri: pathToFileURL(join(folder, 'a.txt')).href }
            ]
        })
        expect(vsCodeFoldersOf(storedList)).toEqual([folder])
    })
})

describe('jetBrainsProjectsOf', () => {
    it('fills in the home folder, decodes the path and reads when the project was last active', () => {
        const xml = jetBrainsFile([{ key: '$USER_HOME$/code/Tom &amp; Jerry', activeAt: 42 }])
        expect(jetBrainsProjectsOf(xml, join(tmpdir(), 'home'))).toEqual([
            { path: join(tmpdir(), 'home', 'code', 'Tom & Jerry'), activeAt: 42 }
        ])
    })
})

function visualStudioFile(entries: { path: string; accessedAt: string }[]): string {
    const list = entries.map(({ path, accessedAt }) => ({
        Key: path,
        Value: { LocalProperties: { FullPath: path, Type: 0 }, LastAccessed: accessedAt, IsLocal: true }
    }))
    const value = JSON.stringify(list).replaceAll('&', '&amp;')
    return `<content><indexed><collection name="CodeContainers.Offline"><value name="value">${value}</value></collection></indexed></content>`
}

describe('visualStudioEntriesOf', () => {
    it('reads each path and when it was last opened, decoding the XML', () => {
        const xml = visualStudioFile([
            { path: 'C:\\code\\Tom & Jerry\\Game.sln', accessedAt: '2026-11-11T21:13:32.58+00:00' }
        ])
        expect(visualStudioEntriesOf(xml)).toEqual([
            { path: 'C:\\code\\Tom & Jerry\\Game.sln', accessedAt: Date.parse('2026-11-11T21:13:32.58Z') }
        ])
    })

    it('finds nothing in a file without the list', () => {
        expect(visualStudioEntriesOf('<content><indexed /></content>')).toEqual([])
    })
})

describe('editorRecentsOf', () => {
    const root = mkdtempSync(join(tmpdir(), 'gitlantern-editors-'))
    const appData = join(root, 'appData')
    const home = join(root, 'home')
    afterAll(() => rmSync(root, { recursive: true, force: true }))

    function repository(name: string): string {
        const path = join(home, name)
        mkdirSync(join(path, '.git'), { recursive: true })
        return path
    }

    const first = repository('first')
    const second = repository('second')
    const alreadyListed = repository('already-listed')
    const notARepository = join(home, 'notes')
    mkdirSync(join(first, 'app'))
    mkdirSync(notARepository)

    const sharedStorage = join(home, '.vscode-shared', 'sharedStorage')
    mkdirSync(sharedStorage, { recursive: true })
    const database = new DatabaseSync(join(sharedStorage, 'state.vscdb'))
    database.exec('CREATE TABLE ItemTable (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB)')
    const folders = [join(first, 'app'), notARepository, join(home, 'deleted'), alreadyListed, first, second]
    database
        .prepare('INSERT INTO ItemTable VALUES (?, ?)')
        .run(
            'history.recentlyOpenedPathsList',
            JSON.stringify({ entries: folders.map((folder) => ({ folderUri: pathToFileURL(folder).href })) })
        )
    database.close()

    for (const [version, projects] of [
        ['AndroidStudio2023.1', [{ key: '$USER_HOME$/first', activeAt: 300 }]],
        [
            'AndroidStudio2026.2',
            [
                { key: '$USER_HOME$/second', activeAt: 200 },
                { key: '$USER_HOME$/first', activeAt: 100 }
            ]
        ]
    ] as const) {
        const options = join(appData, 'Google', version, 'options')
        mkdirSync(options, { recursive: true })
        writeFileSync(join(options, 'recentProjects.xml'), jetBrainsFile([...projects]))
    }
    mkdirSync(join(appData, 'JetBrains', 'consentOptions'), { recursive: true })

    const localAppData = join(root, 'localAppData')
    for (const [version, entries] of [
        ['16.0_1a2b3c4d', [{ path: join(second, 'Second.sln'), accessedAt: '2024-01-01T00:00:00Z' }]],
        ['17.0_01568423', [{ path: join(first, 'app', 'First.sln'), accessedAt: '2026-01-01T00:00:00Z' }]],
        ['17.0_01568423Exp', [{ path: join(alreadyListed, 'Test.sln'), accessedAt: '2026-06-01T00:00:00Z' }]]
    ] as const) {
        const folder = join(localAppData, 'Microsoft', 'VisualStudio', version)
        mkdirSync(folder, { recursive: true })
        writeFileSync(join(folder, 'ApplicationPrivateSettings.xml'), visualStudioFile([...entries]))
        for (const { path } of entries) writeFileSync(path, '')
    }

    const editors = findInstalledEditors({
        appDataPath: appData,
        localAppDataPath: localAppData,
        homePath: home
    })
    const options = { hiddenEditors: [], excludedPaths: [alreadyListed], limit: 10, onReadFailure: vi.fn() }

    it('finds only the editors with a recent-projects file', () => {
        expect(editors.map((editor) => editor.id)).toEqual(['vscode', 'visual-studio', 'android-studio'])
    })

    it('lists each repository once at its top folder, skipping folders that are not repositories or already listed', async () => {
        expect(await editorRecentsOf(editors, options)).toEqual([
            {
                id: 'vscode',
                name: 'VS Code',
                repositories: [
                    { path: first, name: 'first' },
                    { path: second, name: 'second' }
                ]
            },
            {
                id: 'visual-studio',
                name: 'Visual Studio',
                repositories: [
                    { path: first, name: 'first' },
                    { path: second, name: 'second' }
                ]
            },
            {
                id: 'android-studio',
                name: 'Android Studio',
                repositories: [
                    { path: first, name: 'first' },
                    { path: second, name: 'second' }
                ]
            }
        ])
    })

    it('stops at the limit and lists a hidden editor without repositories', async () => {
        expect(await editorRecentsOf(editors, { ...options, limit: 1, hiddenEditors: ['vscode'] })).toEqual([
            { id: 'vscode', name: 'VS Code', repositories: [] },
            { id: 'visual-studio', name: 'Visual Studio', repositories: [{ path: first, name: 'first' }] },
            { id: 'android-studio', name: 'Android Studio', repositories: [{ path: first, name: 'first' }] }
        ])
    })
})
