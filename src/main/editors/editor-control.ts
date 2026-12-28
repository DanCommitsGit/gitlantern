import { existsSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { CHOSEN_PROGRAM_ID, type EditorChoices } from '../../shared/editor-choice'
import type { AppDataStore } from '../repository-session'
import type { SettingsStore } from '../settings'
import { findEditorPrograms, type FoundEditor } from './find-editors'
import { launchEditor } from './launch-editor'
import { readProgramDescription } from './windows-programs'

interface Editor {
    id: string
    name: string
    path: string
}

/** The editors on this computer, and which one opens repositories. */
export class EditorControl {
    private found: Promise<FoundEditor[]> | null = null

    constructor(
        private readonly store: AppDataStore,
        private readonly settings: Pick<SettingsStore, 'get'>,
        private readonly findEditors: () => Promise<FoundEditor[]> = findEditorPrograms,
        private readonly launch: (programPath: string, folder: string) => Promise<void> = launchEditor
    ) {}

    private async editors(): Promise<Editor[]> {
        this.found ??= this.findEditors().catch((error: unknown) => {
            this.found = null
            throw error
        })
        const program = this.store.get('editorProgram')
        const chosen =
            program !== null && existsSync(program.path) ? [{ id: CHOSEN_PROGRAM_ID, ...program }] : []
        return [...(await this.found), ...chosen]
    }

    // The user's choice, or else VS Code, or else the first editor found.
    private current(editors: Editor[]): Editor | null {
        const chosenId = this.settings.get('editor')
        return (
            editors.find((editor) => editor.id === chosenId) ??
            editors.find((editor) => editor.id === 'vscode') ??
            editors.find((editor) => editor.id !== CHOSEN_PROGRAM_ID) ??
            null
        )
    }

    /** `searchAgain` looks for editors installed or removed since the last search. */
    async choices(searchAgain = false): Promise<EditorChoices> {
        if (searchAgain) this.found = null
        const editors = await this.editors()
        return {
            editors: editors.map(({ id, name }) => ({ id, name })),
            currentId: this.current(editors)?.id ?? null
        }
    }

    /** Lists the program at `programPath` among the editors, in place of one chosen before. */
    async chooseProgram(programPath: string): Promise<void> {
        const description =
            process.platform === 'win32' ? await readProgramDescription(programPath).catch(() => null) : null
        const name = description ?? basename(programPath, extname(programPath))
        this.store.set('editorProgram', { path: programPath, name })
    }

    async open(folder: string): Promise<void> {
        const editor = this.current(await this.editors())
        if (editor === null) throw new Error('No editor was found. Choose one in Settings.')
        await this.launch(editor.path, folder)
    }
}
