import type { ContextMenuParams, MenuItemConstructorOptions } from 'electron'

export interface TextFieldActions {
    replaceMisspelling(suggestion: string): void
    addToDictionary(word: string): void
    cut(): void
    copy(): void
    paste(): void
    selectAll(): void
}

/** The items of a text field's right-click menu. */
export function textFieldMenuTemplate(
    {
        misspelledWord,
        dictionarySuggestions,
        editFlags
    }: Pick<ContextMenuParams, 'misspelledWord' | 'dictionarySuggestions' | 'editFlags'>,
    actions: TextFieldActions
): MenuItemConstructorOptions[] {
    const suggestions: MenuItemConstructorOptions[] = dictionarySuggestions.map((suggestion) => ({
        label: suggestion,
        click: () => actions.replaceMisspelling(suggestion)
    }))
    const spelling: MenuItemConstructorOptions[] = [
        ...(suggestions.length > 0 ? suggestions : [{ label: 'No suggestions', enabled: false }]),
        { type: 'separator' },
        { label: 'Add to dictionary', click: () => actions.addToDictionary(misspelledWord) },
        { type: 'separator' }
    ]
    return [
        ...(misspelledWord === '' ? [] : spelling),
        { label: 'Cut', enabled: editFlags.canCut, click: () => actions.cut() },
        { label: 'Copy', enabled: editFlags.canCopy, click: () => actions.copy() },
        { label: 'Paste', enabled: editFlags.canPaste, click: () => actions.paste() },
        { type: 'separator' },
        { label: 'Select all', enabled: editFlags.canSelectAll, click: () => actions.selectAll() }
    ]
}
