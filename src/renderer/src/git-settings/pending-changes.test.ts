import { describe, expect, it } from 'vitest'
import type {
    GitConfigChange,
    GitConfigEntry,
    GitConfigOperation,
    GitConfigSnapshot,
    GitConfigTarget
} from '../../../shared/git-config'
import {
    addPendingChange,
    keptAfterPartialSave,
    pendingLines,
    valuesIn,
    withPendingChanges
} from './pending-changes'

const SYSTEM: GitConfigTarget = { kind: 'system' }

function entry(name: string, value: string, scope: GitConfigEntry['scope'] = 'system'): GitConfigEntry {
    return { scope, file: `/${scope}`, isIncluded: false, name, value }
}

function snapshot(entries: GitConfigEntry[]): GitConfigSnapshot {
    return {
        hasRepository: false,
        isWorktreeConfigEnabled: false,
        files: { system: '/system', global: '/global', local: null, worktree: null },
        entries,
        filesNeedingAdministrator: ['/system']
    }
}

const saved = snapshot([
    entry('credential.helper', 'first'),
    entry('credential.helper', 'second'),
    entry('core.editor', 'vim'),
    entry('core.editor', 'nano', 'global')
])

function change(operation: GitConfigOperation, name = 'credential.helper'): GitConfigChange {
    return { target: SYSTEM, name, operation }
}

function afterOperations(operations: GitConfigOperation[], name = 'credential.helper'): string[] {
    const changes = operations.map((operation) => change(operation, name))
    return valuesIn(withPendingChanges(saved, changes), name, SYSTEM)
}

describe('withPendingChanges', () => {
    it('lays each operation over the entries', () => {
        expect(afterOperations([{ kind: 'add', value: 'third' }])).toEqual(['first', 'second', 'third'])
        expect(afterOperations([{ kind: 'remove-value', value: 'first' }])).toEqual(['second'])
        expect(afterOperations([{ kind: 'set', value: 'emacs' }], 'core.editor')).toEqual(['emacs'])
        expect(afterOperations([{ kind: 'unset' }], 'core.editor')).toEqual([])
    })

    it('keeps the order of replaced values', () => {
        expect(afterOperations([{ kind: 'replace', previousValue: 'first', value: 'new' }])).toEqual([
            'new',
            'second'
        ])
    })

    it('puts a new system setting before the settings of later files', () => {
        const names = withPendingChanges(saved, [
            change({ kind: 'set', value: 'x' }, 'core.pager')
        ]).entries.map(({ scope, name }) => `${scope} ${name}`)

        expect(names.slice(-2)).toEqual(['system core.pager', 'global core.editor'])
    })
})

describe('addPendingChange', () => {
    it('replaces earlier operations with a set', () => {
        const first = addPendingChange([], change({ kind: 'set', value: 'a' }, 'core.editor'), saved)
        const second = addPendingChange(first, change({ kind: 'set', value: 'b' }, 'core.editor'), saved)

        expect(second).toEqual([change({ kind: 'set', value: 'b' }, 'core.editor')])
    })

    it('drops a change that ends where it began', () => {
        const changed = addPendingChange([], change({ kind: 'set', value: 'a' }, 'core.editor'), saved)

        expect(
            addPendingChange(changed, change({ kind: 'set', value: 'vim' }, 'core.editor'), saved)
        ).toEqual([])
    })

    it('keeps a change that only reorders the values', () => {
        const removed = addPendingChange([], change({ kind: 'remove-value', value: 'first' }), saved)
        const added = addPendingChange(removed, change({ kind: 'add', value: 'first' }), saved)

        expect(added).toHaveLength(2)
    })
})

describe('keptAfterPartialSave', () => {
    it('leaves out the changes to keys whose saved values changed', () => {
        const sent = [change({ kind: 'add', value: 'third' }), change({ kind: 'unset' }, 'core.editor')]
        const after = snapshot([...saved.entries, entry('credential.helper', 'third')])

        expect(keptAfterPartialSave(sent, sent, saved, after)).toEqual([sent[1]])
    })
})

describe('pendingLines', () => {
    it('gives each key one line with its old and new values', () => {
        const changes = [
            change({ kind: 'add', value: 'third' }),
            change({ kind: 'remove-value', value: 'first' })
        ]

        expect(pendingLines(changes, saved)).toMatchObject([
            { previousValues: ['first', 'second'], values: ['second', 'third'] }
        ])
    })
})
