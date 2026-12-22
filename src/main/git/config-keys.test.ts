import { describe, expect, it } from 'vitest'
import { plainSettingName } from '../../renderer/src/git-settings/plain-setting-name'
import { configEffectOf, hasEffectRule } from '../../shared/git-config-effects'
import { parseDocumentedKeys, readDocumentedKeys } from './config-keys'
import { includedGit } from './included-git'

describe('parseDocumentedKeys', () => {
    it('lists the keys sorted, without the closing sentence or a condition that is not a key', () => {
        const output = [
            'user.name',
            'alias.*',
            'hasconfig:remote.*.url',
            'remote.<name>.url',
            '',
            "'git help config' for more information"
        ].join('\n')

        expect(parseDocumentedKeys(output).map(({ name }) => name)).toEqual([
            'alias.*',
            'include.path',
            'includeIf.<condition>.path',
            'remote.<name>.url',
            'user.name'
        ])
    })

    it('says what changing each key does', () => {
        expect(parseDocumentedKeys('color.ui\npull.rebase')).toMatchObject([
            { name: 'color.ui', effect: 'command-line-only' },
            { name: 'include.path', effect: 'changes-gitlantern' },
            { name: 'includeIf.<condition>.path', effect: 'changes-gitlantern' },
            { name: 'pull.rebase', effect: 'changes-gitlantern' }
        ])
    })
})

describe('plain setting names', () => {
    it('has a name for every key that the included git lists', async () => {
        const git = await includedGit(null)

        const unnamed = (await readDocumentedKeys(git))
            .filter(({ name }) => plainSettingName(name) === undefined)
            .map(({ name }) => name)

        expect(unnamed, `setting-names.ts has no name for ${unnamed.join(', ')}`).toEqual([])
    })
})

describe('git-config-effects rules', () => {
    it('has a rule for every key that the included git lists', async () => {
        const git = await includedGit(null)

        const unmatched = (await readDocumentedKeys(git))
            .filter(({ name }) => !hasEffectRule(name))
            .map(({ name }) => name)

        expect(unmatched, `No rule in git-config-effects.ts names ${unmatched.join(', ')}`).toEqual([])
    })

    it.each([
        ['advice.detachedHead', 'command-line-only'],
        ['alias.co', 'command-line-only'],
        ['color.ui', 'command-line-only'],
        ['core.pager', 'command-line-only'],
        ['core.editor', 'command-line-only'],
        ['add.interactive.useBuiltin', 'command-line-only'],
        ['diff.tool', 'command-line-only'],
        ['push.autoSetupRemote', 'command-line-only'],
        ['mergetool.<tool>.path', 'command-line-only'],
        ['core.autocrlf', 'changes-gitlantern'],
        ['push.default', 'changes-gitlantern'],
        ['pull.rebase', 'changes-gitlantern'],
        ['diff.algorithm', 'changes-gitlantern'],
        ['add.ignoreErrors', 'changes-gitlantern'],
        ['mytool.setting', 'changes-gitlantern']
    ] as const)('says %s is %s', (key, effect) => {
        expect(configEffectOf(key)).toBe(effect)
    })
})
