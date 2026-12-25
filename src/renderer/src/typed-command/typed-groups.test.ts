import { describe, expect, it } from 'vitest'
import type { Suggestion } from '../../../shared/typed-command/suggestion-types'
import { tabSuggestion, typedGroups } from './typed-groups'

const suggestion = (kind: Suggestion['kind'], text: string): Suggestion => ({
    kind,
    text,
    description: '',
    insertText: `${text} `
})

const groups = typedGroups({
    run: { line: 'git ch', disabledReason: null, isChecking: false },
    view: null,
    buttons: [],
    suggestions: [
        suggestion('command', 'checkout'),
        suggestion('branch', 'main'),
        suggestion('alias', 'chill')
    ]
})

describe('typedGroups', () => {
    it('lists Run first and gathers suggestions under one heading for their kind', () => {
        expect(groups.map((group) => [group.value, group.items.map((row) => row.label)])).toEqual([
            ['run', ['git ch']],
            ['Commands', ['checkout', 'chill']],
            ['Branches', ['main']]
        ])
    })
})

describe('tabSuggestion', () => {
    it('takes the first listed suggestion from the Run row, and else the highlighted one', () => {
        expect(tabSuggestion(groups, groups[0].items[0])?.text).toBe('checkout')
        expect(tabSuggestion(groups, groups[2].items[0])?.text).toBe('main')
        expect(tabSuggestion(groups, null)).toBeNull()
    })
})
