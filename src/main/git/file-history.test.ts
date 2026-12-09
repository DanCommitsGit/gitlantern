import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { formatCommand } from '../../shared/git-actions'
import { readFileBlame } from './file-blame'
import { readFileLog } from './file-log'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('file history and blame', () => {
    let repository: TestRepository
    let gitPath: string

    function location(): { gitPath: string; repositoryPath: string } {
        return { gitPath, repositoryPath: repository.path }
    }

    function commitAll(message: string): string {
        repository.git('add', '--all')
        repository.git('commit', '-qm', message)
        return repository.git('rev-parse', 'HEAD').trim()
    }

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    beforeEach(() => {
        repository = createTestRepository()
        repository.git('config', 'core.autocrlf', 'false')
    })

    afterEach(() => {
        repository.remove()
    })

    it('lists the commits that changed a file, back through a rename, with its path in each', async () => {
        repository.writeFile('old name.txt', 'a\nb\n')
        const added = commitAll('Add')
        repository.writeFile('other.txt', 'x\n')
        commitAll('Unrelated')
        repository.git('mv', 'old name.txt', 'new name.txt')
        const renamed = commitAll('Rename')
        repository.writeFile('new name.txt', 'a\nB\n')
        const changed = commitAll('Change')

        const log = await readFileLog(location(), 'new name.txt', null)

        expect(log.startHash).toBeNull()
        expect(log.record.typedCommand).toBe(formatCommand(['log', '--follow', '--', 'new name.txt']))
        expect(log.commits.map((commit) => [commit.hash, commit.subject, commit.file])).toEqual([
            [changed, 'Change', { status: 'M', path: 'new name.txt' }],
            [renamed, 'Rename', { status: 'R', originalPath: 'old name.txt', path: 'new name.txt' }],
            [added, 'Add', { status: 'A', path: 'old name.txt' }]
        ])
    })

    it('reads a history back from a commit that is not on the current branch', async () => {
        repository.writeFile('a.txt', 'a\n')
        const base = commitAll('Add a')
        repository.git('switch', '-qc', 'side')
        repository.writeFile('a.txt', 'side\n')
        const side = commitAll('Change a on side')
        repository.git('switch', '-q', 'main')

        const fromSide = await readFileLog(location(), 'a.txt', side)
        expect(fromSide.startHash).toBe(side)
        expect(fromSide.commits.map((commit) => commit.hash)).toEqual([side, base])

        const fromBase = await readFileLog(location(), 'a.txt', base)
        expect(fromBase.startHash).toBeNull()
    })

    it('lists the commits on both sides of a merge, each with the file', async () => {
        repository.writeFile('a.txt', 'a\nb\nc\nd\n')
        commitAll('Add a')
        repository.git('switch', '-qc', 'side')
        repository.writeFile('a.txt', 'a\nb\nc\nside\n')
        commitAll('Side')
        repository.git('switch', '-q', 'main')
        repository.writeFile('a.txt', 'main\nb\nc\nd\n')
        commitAll('Main')
        repository.git('merge', '-q', '--no-edit', 'side')

        const log = await readFileLog(location(), 'a.txt', null)

        expect(log.commits.map((commit) => commit.subject).sort()).toEqual(['Add a', 'Main', 'Side'])
        expect(log.commits.every((commit) => commit.file?.path === 'a.txt')).toBe(true)
    })

    it('blames each line on its commit, and uncommitted lines on no commit', async () => {
        repository.writeFile('a.txt', 'one\r\ntwo\n')
        const first = commitAll('First')
        repository.writeFile('a.txt', 'one\r\nTWO\n')
        const second = commitAll('Second')
        repository.writeFile('a.txt', 'one\r\nTWO\nthree\n')

        const blame = await readFileBlame(location(), 'a.txt', null, false)

        if (blame.kind !== 'text') throw new Error(`Expected a text blame, got ${blame.kind}`)
        expect(blame.record.typedCommand).toBe('git blame -- a.txt')
        expect(blame.lines).toEqual([
            { commitHash: first, text: 'one' },
            { commitHash: second, text: 'TWO' },
            { commitHash: null, text: 'three' }
        ])
        expect(blame.commits[second]).toEqual({
            hash: second,
            summary: 'Second',
            authorName: 'Test Author',
            authorEmail: 'author@example.com',
            authorDate: '2026-01-01T00:00:00.000Z'
        })
        expect(Object.keys(blame.commits)).toHaveLength(2)
    })

    it("blames a commit's version, or its parent's for a commit that deletes the file", async () => {
        repository.writeFile('a.txt', 'one\n')
        const first = commitAll('First')
        repository.writeFile('a.txt', 'two\n')
        const second = commitAll('Second')
        repository.git('rm', '-q', 'a.txt')
        const deletion = commitAll('Delete')

        const atFirst = await readFileBlame(location(), 'a.txt', first, false)
        expect(atFirst.kind === 'text' && atFirst.lines).toEqual([{ commitHash: first, text: 'one' }])

        const beforeDeletion = await readFileBlame(location(), 'a.txt', deletion, true)
        expect(beforeDeletion.kind === 'text' && beforeDeletion.lines).toEqual([
            { commitHash: second, text: 'two' }
        ])
    })

    it('reports a binary file without its lines', async () => {
        repository.writeFile('image.bin', 'a\0b\n')
        commitAll('Add')

        expect((await readFileBlame(location(), 'image.bin', null, false)).kind).toBe('binary')
    })
})
