import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { readOpenSourceNotices } from './open-source-notices'

describe('readOpenSourceNotices', () => {
    const configDocs = {
        gitVersion: '2.56.1',
        source: 'https://github.com/git/git/tree/v2.56.1/Documentation/config'
    }
    let folder: string

    afterEach(() => rmSync(folder, { recursive: true, force: true }))

    it('lists GitLantern, Git and Electron first, then each package version once', () => {
        folder = mkdtempSync(join(tmpdir(), 'gitlantern-notices-'))
        const react = { name: 'react', version: '19.3.0', license: 'MIT', text: 'MIT License' }
        const execa = { name: 'execa', version: '10.2.1', license: 'MIT', text: null }
        writeFileSync(join(folder, 'renderer.json'), JSON.stringify([react]))
        writeFileSync(join(folder, 'main.json'), JSON.stringify([react, execa]))

        const notices = readOpenSourceNotices(folder, { app: '1.2.3', electron: '45.2.3', configDocs })

        expect(notices.map((notice) => `${notice.name}@${notice.version}`)).toEqual([
            'GitLantern@1.2.3',
            'Git@null',
            'Git documentation@2.56.1',
            'Electron@45.2.3',
            'execa@10.2.1',
            'react@19.3.0'
        ])
        expect(notices[0].text).toContain('MIT License')
        expect(notices[1].text).toContain('dugite-native')
        expect(notices[1].text).toContain('GNU GENERAL PUBLIC LICENSE')
        expect(notices[2]).toMatchObject({ license: 'GPL-2.0-only' })
        expect(notices[2].text).toContain(configDocs.source)
        expect(notices[2].text).toContain('GNU GENERAL PUBLIC LICENSE')
    })

    it('lists only GitLantern, Git and Electron when the build wrote no lists and there are no descriptions', () => {
        folder = join(tmpdir(), 'gitlantern-notices-missing')

        expect(
            readOpenSourceNotices(folder, { app: '1.2.3', electron: '45.2.3', configDocs: null }).map(
                (notice) => notice.name
            )
        ).toEqual(['GitLantern', 'Git', 'Electron'])
    })
})
