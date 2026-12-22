import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { parseConfigList, readConfigList } from './config-list'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('parseConfigList', () => {
    it('reads the scope, file, name and value of each setting', () => {
        const output = [
            'global\0file:C:/Users/me/.gitconfig\0user.name\nAnn Example\0',
            'local\0file:.git/config\0core.bare\nfalse\0',
            'command\0command line:\0core.pager\nless -R\0'
        ].join('')

        expect(parseConfigList(output)).toEqual([
            { scope: 'global', file: 'C:/Users/me/.gitconfig', name: 'user.name', value: 'Ann Example' },
            { scope: 'local', file: '.git/config', name: 'core.bare', value: 'false' },
            { scope: 'command', file: null, name: 'core.pager', value: 'less -R' }
        ])
    })

    it('keeps newlines inside a value, and tells a setting with no value from an empty one', () => {
        const output = [
            'local\0file:.git/config\0a.b\nfirst\nsecond\0',
            'local\0file:.git/config\0a.c\0',
            'local\0file:.git/config\0a.d\n\0'
        ].join('')

        expect(parseConfigList(output)).toMatchObject([
            { name: 'a.b', value: 'first\nsecond' },
            { name: 'a.c', value: '', hasNoValue: true },
            { name: 'a.d', value: '' }
        ])
        expect(parseConfigList(output)[2]).not.toHaveProperty('hasNoValue')
    })

    it('reads nothing from empty output', () => {
        expect(parseConfigList('')).toEqual([])
    })
})

describe('readConfigList', () => {
    let repository: TestRepository

    beforeAll(() => isolateGitEnvironment())
    beforeEach(() => {
        repository = createTestRepository()
    })
    afterEach(() => repository.remove())

    it("lists the repository's settings with the local scope and the file they are in", async () => {
        repository.git('config', 'user.name', 'Local Name')

        const entries = await readConfigList({ gitPath: testGitPath() }, repository.path)

        expect(entries.find(({ name }) => name === 'user.name')).toMatchObject({
            scope: 'local',
            value: 'Local Name'
        })
        expect(entries.find(({ name }) => name === 'user.name')?.file).toMatch(/\.git[\\/]config$/)
    })

    it('gives the include file as the file of the settings it holds', async () => {
        repository.writeFile('included.config', '[user]\n\temail = included@example.com\n')
        repository.git('config', 'include.path', '../included.config')

        const entries = await readConfigList({ gitPath: testGitPath() }, repository.path)

        expect(entries.find(({ name }) => name === 'user.email')).toMatchObject({ scope: 'local' })
        expect(entries.find(({ name }) => name === 'user.email')?.file).toMatch(/included\.config$/)
    })
})
