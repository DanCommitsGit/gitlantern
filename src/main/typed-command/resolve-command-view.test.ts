import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from '../git/test-repository'
import { resolveCommandView } from './resolve-command-view'
import type { CommandView } from '../../shared/typed-command/command-view'

isolateGitEnvironment()

describe('resolveCommandView', () => {
    let repository: TestRepository
    let firstHash: string
    let reflogOnlyHash: string
    let stashHash: string
    let noteOnlyHash: string

    beforeAll(() => {
        repository = createTestRepository()
        repository.writeFile('app.txt', 'one\n')
        repository.writeFile('docs/guide.md', 'guide\n')
        repository.writeFile('gone.txt', 'gone\n')
        repository.git('add', '.')
        repository.git('commit', '-qm', 'first')
        firstHash = repository.git('rev-parse', 'HEAD').trim()
        repository.git('tag', '-a', 'v1', '-m', 'release')
        repository.git('tag', 'light')
        repository.git('branch', 'fix')
        repository.git('commit', '-qm', 'dropped', '--allow-empty')
        reflogOnlyHash = repository.git('rev-parse', 'HEAD').trim()
        repository.git('reset', '-q', '--hard', 'HEAD~1')
        repository.writeFile('app.txt', 'two\n')
        repository.git('stash', 'push', '-q')
        stashHash = repository.git('rev-parse', 'refs/stash').trim()
        repository.writeFile('app.txt', 'three\n')
        noteOnlyHash = repository.git('commit-tree', '-m', 'noted', 'HEAD^{tree}', '-p', 'HEAD').trim()
        repository.git('update-ref', 'refs/notes/mine', noteOnlyHash)
        rmSync(join(repository.path, 'gone.txt'))
    })

    afterAll(() => repository.remove())

    function view(text: string): Promise<CommandView | null> {
        return resolveCommandView({ gitPath: testGitPath(), repositoryPath: repository.path }, text)
    }

    it('shows a commit History lists, by any name of the commit', async () => {
        for (const name of ['HEAD', 'light', 'fix', firstHash.slice(0, 8)]) {
            expect(await view(`git show ${name}`)).toEqual({ kind: 'commit', revision: firstHash })
        }
    })

    it('leaves an annotated tag, a tree, a blob and a commit History does not list to git', async () => {
        for (const name of ['v1', 'HEAD:', 'HEAD:app.txt', 'nosuch', reflogOnlyHash, stashHash]) {
            expect(await view(`git show ${name}`), name).toBeNull()
        }
    })

    it('shows a commit that only another ref holds, which All branches lists', async () => {
        expect(await view(`git show ${noteOnlyHash}`)).toEqual({ kind: 'commit', revision: noteOnlyHash })
    })

    it('opens the history of one file git knows', async () => {
        const expected = { kind: 'file-history', path: 'app.txt' }
        expect(await view('git log -- app.txt')).toEqual(expected)
        expect(await view('git log app.txt')).toEqual(expected)
        expect(await view('git log -- docs')).toBeNull()
        expect(await view('git log -- nosuch.txt')).toBeNull()
    })

    it('blames a file that git knows and that is on disk', async () => {
        expect(await view('git blame app.txt')).toEqual({ kind: 'blame', path: 'app.txt' })
        expect(await view('git blame gone.txt')).toBeNull()
        expect(await view('git blame nosuch.txt')).toBeNull()
    })

    it('marks where the paths start among the arguments of git log', async () => {
        expect(await view('git log main app.txt')).toMatchObject({ listArguments: ['main', '--', 'app.txt'] })
        expect(await view('git log fix..main')).toMatchObject({ listArguments: ['fix..main'] })
        expect(await view('git log nosuch')).toMatchObject({ listArguments: ['nosuch'] })
        expect(await view('git log --graph app.txt docs')).toBeNull()
    })

    it('opens Changes for a named file only when the list has the file', async () => {
        expect(await view('git diff -- app.txt')).toEqual({
            kind: 'changes',
            list: 'unstaged',
            path: 'app.txt'
        })
        expect(await view('git diff --staged -- app.txt')).toBeNull()
        expect(await view('git diff -- docs/guide.md')).toBeNull()
    })

    it('gives the full path of a repository to clone from a folder, and leaves a URL as typed', async () => {
        const read = (text: string): Promise<CommandView | null> =>
            resolveCommandView({ gitPath: testGitPath(), repositoryPath: repository.path }, text)
        expect(await read('git clone ./docs')).toEqual({ kind: 'clone', url: join(repository.path, 'docs') })
        const url = 'https://example.com/a.git'
        expect(await read(`git clone ${url}`)).toEqual({ kind: 'clone', url })
    })
})
