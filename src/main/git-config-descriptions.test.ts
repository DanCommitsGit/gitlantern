import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { describeGitConfigKey, readGitConfigDocs, type GitConfigDocs } from './git-config-descriptions'

function readProjectFile(path: string): string {
    return readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
}

const docs: GitConfigDocs = {
    gitVersion: '2.56.1',
    license: 'GPL-2.0-only',
    source: 'https://example.com',
    settings: {
        'core.autocrlf': 'Line endings.',
        'remote.<name>.url': 'The URL of a remote.',
        'color.branch.<slot>': 'Branch colors.',
        'color.branch': 'Whether to color branch output.',
        'alias.*': 'Aliases.',
        'extensions.*': 'Extensions.',
        'extensions.worktreeConfig': 'Per-worktree settings.'
    }
}

describe('describeGitConfigKey', () => {
    const describeKey = describeGitConfigKey(docs)

    it('finds a key whatever its case', () => {
        expect(describeKey('core.autoCRLF')).toBe('Line endings.')
        expect(describeKey('CORE.AUTOCRLF')).toBe('Line endings.')
    })

    it('describes the instances of a key with a placeholder', () => {
        expect(describeKey('remote.origin.url')).toBe('The URL of a remote.')
        expect(describeKey('color.branch.current')).toBe('Branch colors.')
        expect(describeKey('alias.co')).toBe('Aliases.')
    })

    it('finds the key with a placeholder by its documented name', () => {
        expect(describeKey('remote.<name>.url')).toBe('The URL of a remote.')
    })

    it('prefers a key named in full to one with a placeholder', () => {
        expect(describeKey('extensions.worktreeconfig')).toBe('Per-worktree settings.')
        expect(describeKey('extensions.other')).toBe('Extensions.')
        expect(describeKey('color.branch')).toBe('Whether to color branch output.')
    })

    it('has nothing for an unknown key, or when there is no file', () => {
        expect(describeKey('mytool.setting')).toBeNull()
        expect(describeKey('remote.origin.nothing')).toBeNull()
        expect(describeGitConfigKey(null)('core.autocrlf')).toBeNull()
    })
})

describe('readGitConfigDocs', () => {
    it('returns null for a missing file', () => {
        expect(readGitConfigDocs(join('missing-folder', 'git-config-docs.json'))).toBeNull()
    })
})

describe('resources/git-config-docs.json', () => {
    it('is for the git version that dugite downloads', () => {
        const builds = JSON.parse(readProjectFile('node_modules/dugite/script/embedded-git.json')) as Record<
            string,
            { url: string }
        >
        const tag = /\/releases\/download\/v([^/]+)\//.exec(builds['win32-x64'].url)?.[1]
        const shipped = JSON.parse(readProjectFile('resources/git-config-docs.json')) as GitConfigDocs

        expect(tag).toBeDefined()
        expect(shipped.gitVersion).toBe(tag)
        expect(readProjectFile('src/main/git-source-offer.txt')).toContain(
            `from the Git v${shipped.gitVersion} source`
        )
    })

    it('describes the settings a person looks for', () => {
        const { settings } = JSON.parse(readProjectFile('resources/git-config-docs.json')) as GitConfigDocs

        expect(Object.keys(settings).length).toBeGreaterThan(500)
        expect(settings['pull.rebase']).toBeTruthy()
        expect(settings['remote.<name>.url']).toBeTruthy()
    })
})
