import type { EditFlags, MenuItemConstructorOptions } from 'electron'
import { describe, expect, it, vi } from 'vitest'
import { textFieldMenuTemplate, type TextFieldActions } from './text-field-menu-template'

const editFlags = { canCut: false, canCopy: false, canPaste: true, canSelectAll: true } as EditFlags

function actions(): TextFieldActions {
    return {
        replaceMisspelling: vi.fn(),
        addToDictionary: vi.fn(),
        cut: vi.fn(),
        copy: vi.fn(),
        paste: vi.fn(),
        selectAll: vi.fn()
    }
}

function labels(items: MenuItemConstructorOptions[]): string[] {
    return items.map((item) => item.label ?? '-')
}

function click(items: MenuItemConstructorOptions[], label: string): void {
    const item = items.find((candidate) => candidate.label === label)
    ;(item?.click as () => void)()
}

describe('textFieldMenuTemplate', () => {
    it('has the editing items, enabled as the field allows', () => {
        const items = textFieldMenuTemplate(
            { misspelledWord: '', dictionarySuggestions: [], editFlags },
            actions()
        )

        expect(labels(items)).toEqual(['Cut', 'Copy', 'Paste', '-', 'Select all'])
        expect(items.map((item) => item.enabled)).toEqual([false, false, true, undefined, true])
    })

    it('starts with the suggestions for a misspelled word', () => {
        const fieldActions = actions()
        const items = textFieldMenuTemplate(
            { misspelledWord: 'comit', dictionarySuggestions: ['commit', 'comet'], editFlags },
            fieldActions
        )

        expect(labels(items).slice(0, 6)).toEqual(['commit', 'comet', '-', 'Add to dictionary', '-', 'Cut'])
        click(items, 'comet')
        click(items, 'Add to dictionary')
        expect(fieldActions.replaceMisspelling).toHaveBeenCalledWith('comet')
        expect(fieldActions.addToDictionary).toHaveBeenCalledWith('comit')
    })

    it('says when a misspelled word has no suggestions', () => {
        const items = textFieldMenuTemplate(
            { misspelledWord: 'qzxv', dictionarySuggestions: [], editFlags },
            actions()
        )

        expect(items[0]).toEqual({ label: 'No suggestions', enabled: false })
    })
})
