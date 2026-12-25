import { describe, expect, it, vi } from 'vitest'
import { exactRows } from './exact-rows'
import type { SearchAction } from './search-action'

function row(id: string, extra: Partial<SearchAction> = {}): SearchAction {
    return { id, label: id, heading: 'Repository', preview: null, onSelect: vi.fn(), ...extra }
}

const ids = (rows: SearchAction[]): string[] => rows.map((action) => action.id)

const actions = [
    row('Push', { searchWords: ['git push'] }),
    row('Clone', { preview: { typedCommand: 'git clone', explanation: '' } }),
    row('Delete', { searchWords: ['git branch -d'] }),
    row('Switch', {
        searchWords: ['git switch'],
        choices: [{ ...row('switch-fix'), directLabel: 'Switch to fix', names: ['fix'] }]
    }),
    row('hidden', { searchWords: ['git push'], unlisted: true })
]

describe('exactRows', () => {
    it.each([
        ['git push', ['Push']],
        ['git  push ', ['Push']],
        ['GIT.exe push', ['Push']],
        ['git clone', ['Clone']],
        ['git switch fix', ['switch-fix']],
        ['git pus', []],
        ['git push origin', []],
        ['git branch -D', []],
        ['git', []]
    ])('finds the rows that run %s', (command, expected) => {
        expect(ids(exactRows(actions, command))).toEqual(expected)
    })

    it('opens the commits searched for what follows the command, unless there is a flag', () => {
        const commitPicker = {
            commands: ['revert'],
            matchingLabel: (search: string) => `Revert a commit matching "${search}"`
        } as unknown as SearchAction['commitPicker']
        const rows = [row('revert', { commitPicker })]
        expect(exactRows(rows, 'git revert a1b2c3d')[0]).toMatchObject({ commitSearch: 'a1b2c3d' })
        expect(exactRows(rows, 'git revert --abort a1b2c3d')).toEqual([])
    })

    it('lists at most 3 rows', () => {
        const many = ['a', 'b', 'c', 'd'].map((id) => row(id, { searchWords: ['git push'] }))
        expect(exactRows(many, 'git push')).toHaveLength(3)
    })
})
