import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { CHOSEN_PROGRAM_ID } from '../../shared/editor-choice'
import { createMemoryAppDataStore } from '../app-data-store'
import type { SettingsStore } from '../settings'
import { EditorControl } from './editor-control'
import type { FoundEditor } from './find-editors'
import { launchEditor } from './launch-editor'
import { programPathsOf } from './windows-programs'

vi.mock('electron', () => ({ app: {} }))

const vsCode: FoundEditor = { id: 'vscode', name: 'VS Code', path: 'code' }
const webStorm: FoundEditor = { id: 'webstorm', name: 'WebStorm', path: 'webstorm' }

interface TestControl {
    control: EditorControl
    launch: ReturnType<typeof vi.fn<(programPath: string, folder: string) => Promise<void>>>
    // Sets the Editor setting.
    choose(editorId: string): void
}

function controlWith(found: FoundEditor[]): TestControl {
    const launch = vi.fn<(programPath: string, folder: string) => Promise<void>>(async () => {})
    let editorSetting = ''
    const settings = { get: () => editorSetting } as unknown as Pick<SettingsStore, 'get'>
    return {
        launch,
        choose: (editorId) => void (editorSetting = editorId),
        control: new EditorControl(createMemoryAppDataStore(), settings, async () => found, launch)
    }
}

describe('EditorControl', () => {
    it('opens VS Code unless another editor was chosen', async () => {
        const { control, launch, choose } = controlWith([webStorm, vsCode])
        await control.open('repository')
        expect(launch).toHaveBeenLastCalledWith('code', 'repository')

        choose('webstorm')
        await control.open('repository')
        expect(launch).toHaveBeenLastCalledWith('webstorm', 'repository')
    })

    it('uses the first editor when VS Code is not installed, or the chosen one is gone', async () => {
        const { control, choose } = controlWith([webStorm])
        choose('pycharm')

        expect((await control.choices()).currentId).toBe('webstorm')
    })

    it('lists a chosen program after the editors found and opens it', async () => {
        const { control, launch, choose } = controlWith([vsCode])
        await control.chooseProgram(process.execPath)
        choose(CHOSEN_PROGRAM_ID)

        expect((await control.choices()).editors.map((editor) => editor.id)).toEqual([
            'vscode',
            CHOSEN_PROGRAM_ID
        ])
        await control.open('repository')
        expect(launch).toHaveBeenLastCalledWith(process.execPath, 'repository')
    })

    it('says so when there is no editor', async () => {
        const { control } = controlWith([])

        expect((await control.choices()).currentId).toBeNull()
        await expect(control.open('repository')).rejects.toThrow('No editor was found')
    })
})

describe('launchEditor', () => {
    it('rejects when the program cannot start', async () => {
        await expect(launchEditor(join(tmpdir(), 'no-such-editor'), tmpdir())).rejects.toThrow()
    })
})

describe('programPathsOf', () => {
    it('reads program paths from icon values', () => {
        const lines = '"C:\\Apps\\setup.exe",0\r\nC:\\Apps\\Code.exe\r\nC:\\Apps\\app.ico\r\n\r\n'

        expect(programPathsOf(lines)).toEqual(['C:\\Apps\\setup.exe', 'C:\\Apps\\Code.exe'])
    })
})
