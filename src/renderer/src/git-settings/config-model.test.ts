import { describe, expect, it } from 'vitest'
import type { DocumentedConfigKey, GitConfigEntry, GitConfigSnapshot } from '../../../shared/git-config'
import {
    buildConfigSections,
    entriesInScope,
    entriesToList,
    isMultiValuedIn,
    isOverridden,
    itemName,
    type ConfigKey
} from './config-model'

function entry(
    scope: GitConfigEntry['scope'],
    name: string,
    value: string,
    options: Partial<GitConfigEntry> = {}
): GitConfigEntry {
    return { scope, name, value, file: `/${scope}`, isIncluded: false, ...options }
}

function snapshot(entries: GitConfigEntry[]): GitConfigSnapshot {
    return {
        hasRepository: true,
        isWorktreeConfigEnabled: false,
        filesNeedingAdministrator: [],
        files: { system: '/system', global: '/global', local: '/local', worktree: null },
        entries
    }
}

const documentedKeys: DocumentedConfigKey[] = [
    { name: 'core.autoCRLF', effect: 'changes-gitlantern' },
    { name: 'core.editor', effect: 'command-line-only' },
    { name: 'remote.<name>.url', effect: 'changes-gitlantern' },
    { name: 'remote.<name>.fetch', effect: 'changes-gitlantern' },
    { name: 'alias.*', effect: 'command-line-only' },
    { name: 'user.name', effect: 'changes-gitlantern' }
]

function names(items: { kind: string }[]): string[] {
    return (items as Parameters<typeof itemName>[0][]).map((item) => `${item.kind}:${itemName(item)}`)
}

describe('buildConfigSections', () => {
    it('lists the sections by name with each documented key, set or not', () => {
        const sections = buildConfigSections(snapshot([]), documentedKeys)

        expect(sections.map(({ name }) => name)).toEqual(['alias', 'core', 'remote', 'user'])
        expect(names(sections[1].items)).toEqual(['key:core.autoCRLF', 'key:core.editor'])
        expect(sections.map(({ setCount }) => setCount)).toEqual([0, 0, 0, 0])
    })

    it('shows the instances set in any file, each followed by a row to add another', () => {
        const sections = buildConfigSections(
            snapshot([
                entry('global', 'remote.backup.url', 'b'),
                entry('local', 'remote.origin.url', 'o'),
                entry('local', 'remote.origin.fetch', 'f')
            ]),
            documentedKeys
        )

        expect(names(sections.find(({ name }) => name === 'remote')!.items)).toEqual([
            'key:remote.origin.fetch',
            'add-instance:remote.<name>.fetch',
            'key:remote.backup.url',
            'key:remote.origin.url',
            'add-instance:remote.<name>.url'
        ])
    })

    it('counts each key once however many files and values set it', () => {
        const sections = buildConfigSections(
            snapshot([
                entry('global', 'user.name', 'A'),
                entry('local', 'user.name', 'B'),
                entry('local', 'remote.origin.fetch', 'one'),
                entry('local', 'remote.origin.fetch', 'two')
            ]),
            documentedKeys
        )

        expect(sections.find(({ name }) => name === 'user')!.setCount).toBe(1)
        expect(sections.find(({ name }) => name === 'remote')!.setCount).toBe(1)
    })

    it('spells a key as it is documented, and gives a set key that is not documented a row of its own', () => {
        const sections = buildConfigSections(
            snapshot([entry('global', 'core.autocrlf', 'true'), entry('global', 'mytool.color', 'red')]),
            documentedKeys
        )

        const core = sections.find(({ name }) => name === 'core')!
        expect(core.items[0]).toMatchObject({
            kind: 'key',
            key: { name: 'core.autoCRLF', documentedName: 'core.autoCRLF' }
        })
        expect(core.items[0].kind === 'key' && core.items[0].key.entries).toHaveLength(1)
        const mytool = sections.find(({ name }) => name === 'mytool')!
        expect(mytool).toMatchObject({ setCount: 1 })
        expect(mytool.items[0]).toMatchObject({ key: { documentedName: null, effect: 'changes-gitlantern' } })
    })

    it('says which keys only change git on the command line', () => {
        const sections = buildConfigSections(
            snapshot([entry('global', 'alias.co', 'checkout')]),
            documentedKeys
        )

        expect(sections.find(({ name }) => name === 'alias')!.items[0]).toMatchObject({
            key: { name: 'alias.co', effect: 'command-line-only' }
        })
        expect(sections.find(({ name }) => name === 'core')!.items[1]).toMatchObject({
            key: { name: 'core.editor', effect: 'command-line-only' }
        })
    })

    it('does not take a key set once in each of two files as holding several values', () => {
        const sections = buildConfigSections(
            snapshot([entry('system', 'core.autocrlf', 'a'), entry('local', 'core.autocrlf', 'b')]),
            documentedKeys
        )
        const item = sections.find(({ name }) => name === 'core')!.items[0]
        if (item.kind !== 'key') throw new Error('Expected a key')
        expect(item.key.isMultiValued).toBe(false)
        expect(item.key.entries.map((setting) => isOverridden(item.key, setting))).toEqual([true, false])
    })

    it('lets a key that is set more than once, or known to take several values, hold several', () => {
        const sections = buildConfigSections(
            snapshot([entry('local', 'user.name', 'A'), entry('local', 'user.name', 'B')]),
            documentedKeys
        )

        const keyOf = (sectionName: string, index: number): ConfigKey => {
            const item = sections.find(({ name }) => name === sectionName)!.items[index]
            if (item.kind !== 'key') throw new Error('Expected a key')
            return item.key
        }
        expect(keyOf('user', 0).isMultiValued).toBe(true)
        expect(keyOf('core', 0).isMultiValued).toBe(false)
    })
})

describe('entries of a key', () => {
    const key: ConfigKey = {
        name: 'user.name',
        normalizedName: 'user.name',
        documentedName: 'user.name',
        effect: 'changes-gitlantern',
        isKnownMultiValued: false,
        isMultiValued: false,
        entries: [
            entry('system', 'user.name', 'S'),
            entry('global', 'user.name', 'G'),
            entry('local', 'user.name', 'L')
        ]
    }

    it("lists the settings of other scopes, and the tab's own only when a later one replaces it", () => {
        expect(entriesInScope(key, 'global').map(({ value }) => value)).toEqual(['G'])
        expect(entriesToList(key, 'global').map(({ value }) => value)).toEqual(['S', 'G', 'L'])
        expect(entriesToList(key, 'local').map(({ value }) => value)).toEqual(['S', 'G'])
    })

    it('takes a key as holding several values in a tab only when it is known to or the tab holds several', () => {
        const setInTwoFiles = { ...key, isMultiValued: false }
        expect(isMultiValuedIn(setInTwoFiles, 'local')).toBe(false)
        expect(isMultiValuedIn(setInTwoFiles, 'worktree')).toBe(false)
        expect(isMultiValuedIn({ ...key, isKnownMultiValued: true }, 'worktree')).toBe(true)
        const twoInLocal = {
            ...key,
            entries: [entry('local', 'user.name', 'A'), entry('local', 'user.name', 'B')]
        }
        expect(isMultiValuedIn(twoInLocal, 'local')).toBe(true)
        expect(isMultiValuedIn(twoInLocal, 'global')).toBe(false)
    })

    it('says a setting is overridden when a later one exists', () => {
        expect(key.entries.map((setting) => isOverridden(key, setting))).toEqual([true, true, false])
    })

    it('never says a setting of a key with several values is overridden', () => {
        expect(isOverridden({ ...key, isMultiValued: true, isKnownMultiValued: true }, key.entries[0])).toBe(
            false
        )
    })
})
