/** The id of the program the user chose, among the editors. */
export const CHOSEN_PROGRAM_ID = 'program'

/** An app that opens a repository's folder. */
export interface EditorProgram {
    /** An `EditorId`, or `CHOSEN_PROGRAM_ID`. */
    id: string
    name: string
}

export interface EditorChoices {
    /** The editors found on this computer, then the program the user chose, if any. */
    editors: EditorProgram[]
    /** The id of the editor that opens repositories, or null when there is none. */
    currentId: string | null
}

export function currentEditorOf(choices: EditorChoices | null): EditorProgram | null {
    return choices?.editors.find((editor) => editor.id === choices.currentId) ?? null
}
