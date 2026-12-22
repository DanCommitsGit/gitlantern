import { describe, expect, it } from 'vitest'
import type { DocumentedConfigKey, GitConfigEntry, GitConfigSnapshot } from '../../../shared/git-config'
import { remoteNames, visibleCommonGroups, withCommonKeys } from './common-setting-rows'

function entry(name: string, value = 'x'): GitConfigEntry {
    return { scope: 'local', file: '.git/config', isIncluded: false, name, value }
}

function snapshot(entries: GitConfigEntry[], hasRepository = true): GitConfigSnapshot {
    const files = { system: null, global: null, local: null, worktree: null }
    return {
        hasRepository,
        isWorktreeConfigEnabled: false,
        files,
        entries,
        filesNeedingAdministrator: []
    }
}

function visibleKeys(platform: string, config: GitConfigSnapshot): string[] {
    return visibleCommonGroups(platform, config).flatMap(({ settings }) => settings.map(({ key }) => key))
}

const twoRemotes = [entry('remote.origin.url'), entry('remote.my.fork.url')]

describe('the rows of the Common page', () => {
    it('shows long file paths only on Windows', () => {
        expect(visibleKeys('win32', snapshot([]))).toContain('core.longpaths')
        expect(visibleKeys('darwin', snapshot([]))).not.toContain('core.longpaths')
    })

    it('offers a push remote only with a repository that has two or more remotes', () => {
        expect(visibleKeys('win32', snapshot(twoRemotes))).toContain('remote.pushDefault')
        expect(visibleKeys('win32', snapshot(twoRemotes.slice(1)))).not.toContain('remote.pushDefault')
        expect(visibleKeys('win32', snapshot(twoRemotes, false))).not.toContain('remote.pushDefault')
    })

    it('takes remote names that contain dots, once each', () => {
        expect(remoteNames([...twoRemotes, entry('remote.origin.url'), entry('remote.x.fetch')])).toEqual([
            'origin',
            'my.fork'
        ])
    })

    it("adds the keys that git's list leaves out", () => {
        const documented: DocumentedConfigKey[] = [{ name: 'user.name', effect: 'changes-gitlantern' }]
        const names = withCommonKeys(documented, 'win32').map(({ name }) => name)
        expect(names.filter((name) => name === 'user.name')).toHaveLength(1)
        expect(names).toContain('core.longpaths')
        expect(withCommonKeys(documented, 'linux').map(({ name }) => name)).not.toContain('core.longpaths')
    })
})
