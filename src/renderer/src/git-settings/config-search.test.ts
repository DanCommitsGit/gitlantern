import { describe, expect, it } from 'vitest'
import type { DocumentedConfigKey } from '../../../shared/git-config'
import { buildConfigSections, itemName } from './config-model'
import { searchableItems, searchConfigItems } from './config-search'
import { plainSettingName } from './plain-setting-name'

const documentedKeys: DocumentedConfigKey[] = [
    { name: 'pull.rebase', effect: 'changes-gitlantern' },
    { name: 'push.default', effect: 'changes-gitlantern' },
    { name: 'user.name', effect: 'changes-gitlantern' },
    { name: 'remote.<name>.url', effect: 'changes-gitlantern' },
    { name: 'gc.auto', effect: 'changes-gitlantern' }
]

describe('searchConfigItems', () => {
    const searchable = searchableItems(
        buildConfigSections(
            {
                hasRepository: false,
                isWorktreeConfigEnabled: false,
                filesNeedingAdministrator: [],
                files: { system: null, global: null, local: null, worktree: null },
                entries: [
                    {
                        scope: 'local',
                        file: '.git/config',
                        isIncluded: false,
                        name: 'remote.origin.url',
                        value: 'x'
                    }
                ]
            },
            documentedKeys
        )
    )

    it('finds keys across sections, even with a typo', () => {
        expect(searchConfigItems(searchable, 'pul reb').map(itemName)).toContain('pull.rebase')
        expect(searchConfigItems(searchable, 'usr.name').map(itemName)[0]).toBe('user.name')
    })

    it('finds the row that adds an instance of a key with a placeholder', () => {
        expect(searchConfigItems(searchable, 'remote.url').map(itemName)).toContain('remote.<name>.url')
    })

    it('finds a key by its name on the Common page', () => {
        expect(searchConfigItems(searchable, 'Branch to push to').map(itemName)[0]).toBe('push.default')
    })

    it('finds a key, and an instance of a key, by a name that is not on the Common page', () => {
        expect(searchConfigItems(searchable, plainSettingName('gc.auto')!).map(itemName)[0]).toBe('gc.auto')
        expect(searchConfigItems(searchable, 'URL of a remote').map(itemName)).toContain('remote.origin.url')
    })

    it('finds nothing for an empty query', () => {
        expect(searchConfigItems(searchable, '  ')).toEqual([])
    })
})
