import { describe, expect, it, vi } from 'vitest'
import { labelRow } from './label-row'
import type { SearchAction } from './search-action'

function row(label: string): SearchAction {
    return { id: label, label, heading: 'Repository', preview: null, onSelect: vi.fn() }
}

const actions = [row('Git settings…'), row('Push')]
const commands = ['gc', 'push'].map((name) => ({ name, description: '', isAlias: false }))

describe('labelRow', () => {
    it.each([
        ['git se', false],
        ['git settings', true],
        ['GIT  Settings ', true]
    ])('finds the row whose label %s starts', (line, isWholeLabel) => {
        expect(labelRow(actions, line, commands)).toEqual({ row: actions[0], isWholeLabel })
    })

    it.each(['git s', 'git gc', 'git push', 'git settings now', 'git nothing'])(
        'finds no row for %s',
        (line) => {
            expect(labelRow(actions, line, commands)).toBeNull()
        }
    )

    it('leaves out a command or alias of the same name, and waits for the names', () => {
        const alias = { name: 'settings', description: '', isAlias: true }
        expect(labelRow(actions, 'git settings', [...commands, alias])).toBeNull()
        expect(labelRow(actions, 'git settings', [])).toBeNull()
    })
})
