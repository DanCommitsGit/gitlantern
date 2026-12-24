import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { FileDiff } from '../../shared/repository-types'
import { readCommitFiles } from './commit-files'
import { parseRefs, readCommitLog, readRevisionCommit } from './commit-log'
import { readCommitFileDiff } from './file-diff'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('commit history', () => {
    let repository: TestRepository
    let gitPath: string

    function location(): { gitPath: string; repositoryPath: string } {
        return { gitPath, repositoryPath: repository.path }
    }

    function commitFile(path: string, contents: string, message = `Add ${path}`): string {
        repository.writeFile(path, contents)
        repository.git('add', '--', path)
        repository.git('commit', '-qm', message)
        return repository.git('rev-parse', 'HEAD').trim()
    }

    function addedLines(diff: FileDiff): string[] {
        if (diff.kind !== 'text') throw new Error(`Expected a text diff, got ${diff.kind}`)
        return diff.hunks
            .flatMap((hunk) => hunk.lines)
            .filter((line) => line.kind === 'added')
            .map((line) => line.text)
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

    it('reads commits newest first with their parents, refs and message', async () => {
        const first = commitFile('a.txt', 'a\n')
        repository.git('tag', 'v1')
        repository.writeFile('a.txt', 'b\n')
        repository.git('commit', '-qam', 'Change a', '-m', 'Because of b.')
        const second = repository.git('rev-parse', 'HEAD').trim()

        const page = await readCommitLog(location(), 'this-branch', '', 0, 0)

        expect(page.hasMore).toBe(false)
        expect(page.record?.typedCommand).toBe('git log')
        // Git prints a UTC offset as `Z` or `+00:00` depending on its version.
        const authorTimestamps = page.commits.map((commit) => new Date(commit.authorDate).getTime())
        expect(authorTimestamps).toEqual([Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 1)])
        const committerTimestamps = page.commits.map((commit) => new Date(commit.committerDate).getTime())
        expect(committerTimestamps).toEqual([Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 1)])
        expect(page.commits).toMatchObject([
            {
                hash: second,
                parentHashes: [first],
                refs: [{ kind: 'head', name: 'main' }],
                subject: 'Change a',
                body: 'Because of b.',
                authorName: 'Test Author',
                authorEmail: 'author@example.com'
            },
            {
                hash: first,
                parentHashes: [],
                refs: [{ kind: 'tag', name: 'v1' }],
                subject: 'Add a.txt',
                body: '',
                authorName: 'Test Author',
                authorEmail: 'author@example.com'
            }
        ])
    })

    it('reads the commit a revision names, and nothing for other text', async () => {
        const subject = async (revision: string): Promise<string | undefined> =>
            (await readRevisionCommit(location(), revision))?.subject
        expect(await subject('HEAD')).toBeUndefined()

        const first = commitFile('a.txt', 'a\n')
        repository.git('tag', '-am', 'Release', 'v1')
        repository.git('update-ref', 'refs/remotes/origin/main', first)
        repository.git('branch', 'fix/login')
        commitFile('b.txt', 'b\n')

        expect(await subject('HEAD')).toBe('Add b.txt')
        expect(await subject('@')).toBe('Add b.txt')
        for (const revision of ['HEAD~1', 'fix/login', 'origin/main', 'v1', first.slice(0, 8)]) {
            expect(await subject(revision)).toBe('Add a.txt')
        }
        for (const revision of ['gone', 'HEAD~99', '--all', '-1']) {
            expect(await subject(revision)).toBeUndefined()
        }
    })

    it('limits the log by scope', async () => {
        commitFile('base.txt', 'a\n')
        repository.git('switch', '-qc', 'side')
        commitFile('side.txt', 'a\n')
        repository.git('switch', '-q', 'main')
        commitFile('main.txt', 'a\n')
        repository.git('switch', '-qc', 'other')
        commitFile('other.txt', 'a\n')
        repository.git('switch', '-q', 'main')
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge side', 'side')

        const subjects = async (scope: Parameters<typeof readCommitLog>[1]): Promise<string[]> =>
            (await readCommitLog(location(), scope, '', 0, 0)).commits.map((commit) => commit.subject)

        expect(await subjects('all-branches')).toContain('Add other.txt')
        expect(await subjects('this-branch')).toEqual(
            expect.arrayContaining(['Merge side', 'Add side.txt', 'Add main.txt', 'Add base.txt'])
        )
        expect(await subjects('this-branch')).not.toContain('Add other.txt')
        expect(await subjects('first-parent')).toEqual(['Merge side', 'Add main.txt', 'Add base.txt'])
    })

    it('leaves stashes out of the log of all branches', async () => {
        commitFile('a.txt', 'a\n')
        repository.writeFile('a.txt', 'b\n')
        repository.writeFile('untracked.txt', 'a\n')
        repository.git('stash', 'push', '-q', '--include-untracked', '-m', 'half-done refactor')

        const page = await readCommitLog(location(), 'all-branches', '', 0, 0)

        expect(page.commits.map((commit) => commit.subject)).toEqual(['Add a.txt'])
    })

    it('searches the message and author loosely and the hash by its start, without regard to case', async () => {
        const first = commitFile('a.txt', 'a\n', 'Fix the parser')
        commitFile('b.txt', 'a\n', 'Add a lexer')

        const subjects = async (search: string): Promise<string[]> =>
            (await readCommitLog(location(), 'this-branch', search, 0, 0)).commits.map(
                (commit) => commit.subject
            )

        expect(await subjects('PARSER')).toEqual(['Fix the parser'])
        expect(await subjects('parsre')).toEqual(['Fix the parser'])
        expect(await subjects(first.slice(0, 8))).toEqual(['Fix the parser'])
        expect(await subjects('test author')).toEqual(['Add a lexer', 'Fix the parser'])
        expect(await subjects('nothing like this')).toEqual([])
        expect((await readCommitLog(location(), 'this-branch', 'parser', 0, 0)).record).toBeNull()
    })

    it('skips commits for later pages', async () => {
        commitFile('a.txt', 'a\n')
        commitFile('b.txt', 'a\n')

        const page = await readCommitLog(location(), 'this-branch', '', 1, 0)

        expect(page.commits.map((commit) => commit.subject)).toEqual(['Add a.txt'])
        expect(page.record).toBeNull()
    })

    it('reads past one page when asked for a minimum count', { timeout: 60_000 }, async () => {
        for (let number = 1; number <= 205; number++) {
            repository.git('commit', '--allow-empty', '-qm', `Commit ${number}`)
        }

        const firstPage = await readCommitLog(location(), 'this-branch', '', 0, 0)
        const longPage = await readCommitLog(location(), 'this-branch', '', 0, 203)
        const everything = await readCommitLog(location(), 'this-branch', '', 0, 1000)

        expect(firstPage.commits).toHaveLength(200)
        expect(firstPage.hasMore).toBe(true)
        expect(longPage.commits).toHaveLength(203)
        expect(longPage.hasMore).toBe(true)
        expect(longPage.commits.slice(0, 200)).toEqual(firstPage.commits)
        expect(everything.commits).toHaveLength(205)
        expect(everything.hasMore).toBe(false)
    })

    it('names HEAD when not on a branch and leaves out refs that are not branches or tags', () => {
        expect(
            parseRefs('HEAD, refs/heads/main, refs/remotes/origin/main, refs/remotes/origin/HEAD, refs/stash')
        ).toEqual([
            { kind: 'head', name: 'HEAD' },
            { kind: 'branch', name: 'main' },
            { kind: 'remote', name: 'origin/main' }
        ])
    })

    it('lists the files of a first commit and of a rename', async () => {
        const first = commitFile('old name.txt', 'same\ncontent\nhere\n')
        repository.git('mv', 'old name.txt', 'new name.txt')
        repository.git('commit', '-qm', 'Rename')
        const rename = repository.git('rev-parse', 'HEAD').trim()

        expect(await readCommitFiles(location(), first)).toEqual([{ path: 'old name.txt', status: 'A' }])
        expect(await readCommitFiles(location(), rename)).toEqual([
            { path: 'new name.txt', status: 'R', originalPath: 'old name.txt' }
        ])
    })

    it('compares a merge commit with its first parent', async () => {
        commitFile('base.txt', 'a\n')
        repository.git('switch', '-qc', 'side')
        commitFile('side.txt', 'from side\n')
        repository.git('switch', '-q', 'main')
        commitFile('main.txt', 'a\n')
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge side', 'side')
        const merge = repository.git('rev-parse', 'HEAD').trim()

        expect(await readCommitFiles(location(), merge)).toEqual([{ path: 'side.txt', status: 'A' }])
        expect(
            addedLines(
                await readCommitFileDiff(location(), merge, { path: 'side.txt', status: 'A' }, false, false)
            )
        ).toEqual(['from side'])
    })

    it('rejects a commit that looks like an option without writing a file', async () => {
        commitFile('a.txt', 'a\n')
        const outputPath = join(repository.path, 'written.txt')

        await expect(readCommitFiles(location(), `--output=${outputPath}`)).rejects.toThrow()
        await expect(
            readCommitFileDiff(
                location(),
                `--output=${outputPath}`,
                { path: 'a.txt', status: 'A' },
                false,
                false
            )
        ).rejects.toThrow()
        expect(existsSync(outputPath)).toBe(false)
    })

    it('reads one file of a commit and whether the diff reaches the end of the file', async () => {
        commitFile('a.txt', 'one\n')
        commitFile('b.txt', 'other\n')
        repository.writeFile('a.txt', 'one\ntwo\n')
        repository.writeFile('b.txt', 'changed\n')
        repository.git('commit', '-qam', 'Change both')
        const commit = repository.git('rev-parse', 'HEAD').trim()
        commitFile('a.txt', 'one\ntwo\nthree\n', 'Later change')

        const diff = await readCommitFileDiff(
            location(),
            commit,
            { path: 'a.txt', status: 'M' },
            false,
            false
        )

        expect(addedLines(diff)).toEqual(['two'])
        expect(diff).toMatchObject({
            reachesEndOfFile: true,
            oldSource: { kind: 'object', objectName: `${commit}^:a.txt` },
            newSource: { kind: 'object', objectName: `${commit}:a.txt` },
            newLineCount: 2
        })
    })

    it('reads a commit whose only change is whitespace as such when ignoring whitespace', async () => {
        commitFile('a.txt', 'one\n')
        commitFile('a.txt', 'one \n', 'Add a space')
        const commit = repository.git('rev-parse', 'HEAD').trim()

        expect(
            await readCommitFileDiff(location(), commit, { path: 'a.txt', status: 'M' }, false, true)
        ).toEqual({ kind: 'whitespace-only' })
    })
})
