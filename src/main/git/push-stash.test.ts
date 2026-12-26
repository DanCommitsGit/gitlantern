import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { CommandRecord } from '../../shared/command-record'
import { planStash, stashAffectsOperation, type StashRequest } from '../../shared/stash-plan'
import { pushStash } from './push-stash'
import { readRepositoryStatus } from './repository-status'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('pushStash', () => {
    let repository: TestRepository

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(() => {
        repository = createTestRepository()
        repository.git('config', 'core.autocrlf', 'false')
        for (const path of ['a.txt', 'b.txt', 'old.txt', 'gone.txt']) {
            repository.writeFile(path, `${path}\none\ntwo\nthree\nfour\n`)
        }
        repository.writeFile('.gitignore', 'logs/\n')
        repository.git('add', '.')
        repository.git('commit', '-q', '-m', 'First')
    })

    afterEach(() => {
        repository.remove()
    })

    const target = (): { gitPath: string; repositoryPath: string } => ({
        gitPath: testGitPath(),
        repositoryPath: repository.path
    })

    async function stash(files: StashRequest['files'], keepStaged = false): Promise<CommandRecord[]> {
        const request = { message: 'picked', files, keepStaged }
        return pushStash(target(), planStash(request, await readRepositoryStatus(target())))
    }

    const status = (): string => repository.git('status', '--porcelain', '--untracked-files=all')
    const stashedFiles = (): string =>
        repository.git('stash', 'show', '--include-untracked', '--name-status', '--no-renames')

    it('leaves the staged changes of other files out of the stash', async () => {
        repository.writeFile('a.txt', 'changed\n')
        repository.writeFile('b.txt', 'changed\n')
        repository.git('add', 'b.txt')

        const [record] = await stash(['a.txt'])

        expect(record.exitCode).toBe(0)
        expect(record.typedCommand).toBe('git stash push -m picked -- a.txt')
        expect(status()).toBe('M  b.txt\n')
        expect(stashedFiles()).toBe('M\ta.txt\n')
    })

    it('stashes a staged rename, a staged deletion and a partly staged file', async () => {
        repository.git('mv', 'old.txt', 'new.txt')
        repository.git('rm', '-q', 'gone.txt')
        repository.writeFile('a.txt', 'staged\n')
        repository.git('add', 'a.txt')
        repository.writeFile('a.txt', 'then edited\n')
        repository.writeFile('b.txt', 'changed\n')

        const records = await stash(['new.txt', 'gone.txt', 'a.txt'])

        expect(records.map((record) => record.exitCode)).toEqual([0, 0])
        expect(status()).toBe(' M b.txt\n')
        expect(stashedFiles()).toBe('M\ta.txt\nD\tgone.txt\nA\tnew.txt\nD\told.txt\n')
    })

    it('takes only the picked untracked and ignored files', async () => {
        repository.writeFile('picked.txt', 'new\n')
        repository.writeFile('left.txt', 'new\n')
        repository.writeFile('logs/today.log', 'log\n')

        const [record] = await stash(['picked.txt', 'logs/'])

        expect(record.exitCode).toBe(0)
        expect(status()).toBe('?? left.txt\n')
        expect(stashedFiles()).toBe('A\tlogs/today.log\nA\tpicked.txt\n')
    })

    it('stashes only the staged changes', async () => {
        repository.writeFile('a.txt', 'changed\n')
        repository.git('add', 'a.txt')
        repository.writeFile('b.txt', 'changed\n')

        const [record] = await stash('staged')

        expect(record.typedCommand).toBe('git stash push --staged -m picked')
        expect(status()).toBe(' M b.txt\n')
        expect(stashedFiles()).toBe('M\ta.txt\n')
    })

    it('keeps no stash when git cannot take the staged changes out of a file', async () => {
        repository.writeFile('a.txt', 'a.txt\nONE\ntwo\nthree\nfour\n')
        repository.git('add', 'a.txt')
        repository.writeFile('a.txt', 'a.txt\nONE\nTWO\nthree\nfour\n')
        const statusBefore = status()

        const [failed] = await stash('staged')

        expect(failed.exitCode).not.toBe(0)
        expect(failed.output).toContain('No stash was made')
        expect(status()).toBe(statusBefore)
        expect(repository.git('stash', 'list')).toBe('')
    })

    it('leaves staged changes in place when asked to', async () => {
        repository.writeFile('a.txt', 'changed\n')
        repository.git('add', 'a.txt')
        repository.writeFile('b.txt', 'changed\n')

        await stash(['a.txt', 'b.txt'], true)

        expect(status()).toBe('M  a.txt\n')
        expect(stashedFiles()).toBe('M\ta.txt\nM\tb.txt\n')
    })

    it('leaves the picked and unpicked staged changes in place when asked to', async () => {
        repository.writeFile('a.txt', 'changed\n')
        repository.writeFile('b.txt', 'changed\n')
        repository.git('add', '.')

        const [record] = await stash(['a.txt'], true)

        expect(record.exitCode).toBe(0)
        expect(status()).toBe('M  a.txt\nM  b.txt\n')
        expect(stashedFiles()).toBe('M\ta.txt\n')
    })

    function stageBinaryChange(): void {
        repository.writeFile('image.bin', 'a\0b\n')
        repository.git('add', 'image.bin')
        repository.git('commit', '-q', '-m', 'Add an image')
        repository.writeFile('image.bin', 'a\0c\n')
        repository.git('add', 'image.bin')
    }

    it('stashes a picked binary file', async () => {
        stageBinaryChange()

        const [record] = await stash(['image.bin'])

        expect(record.exitCode).toBe(0)
        expect(status()).toBe('')
    })

    it('stashes a staged binary file, or keeps no stash when git cannot', async () => {
        stageBinaryChange()

        const [record] = await stash('staged')

        // Older git can't take the change out of the file, so the stash is dropped.
        if (record.exitCode !== 0) {
            expect(record.output).toContain('include a binary file')
            expect(repository.git('stash', 'list')).toBe('')
            expect(status()).toBe('M  image.bin\n')
            return
        }
        expect(status()).toBe('')
        repository.git('stash', 'pop', '-q', '--index')
        expect(status()).toBe('M  image.bin\n')
        expect(repository.git('show', ':image.bin')).toBe('a\0c\n')
    })

    it('refuses to leave a staged removal in place with nothing else picked', async () => {
        repository.git('rm', '-q', 'gone.txt')

        repository.writeFile('b.txt', 'changed\n')

        await expect(stash(['gone.txt'], true)).rejects.toThrow("Staged deletions can't be stashed")
    })

    it('knows which stashes change a stopped operation', async () => {
        repository.writeFile('a.txt', 'changed\n')
        repository.git('add', 'a.txt')
        repository.writeFile('b.txt', 'changed\n')
        const current = await readRepositoryStatus(target())
        const affects = (operation: 'merge' | 'rebase', files: StashRequest['files']): boolean => {
            const request = { message: '', files, keepStaged: false }
            return stashAffectsOperation({ kind: operation }, planStash(request, current), request, current)
        }

        expect(affects('merge', 'staged')).toBe(true)
        expect(affects('merge', ['a.txt', 'b.txt'])).toBe(true)
        expect(affects('merge', ['a.txt'])).toBe(false)
        expect(affects('rebase', ['a.txt'])).toBe(true)
        expect(affects('rebase', ['b.txt'])).toBe(false)

        const everything: StashRequest = { message: '', files: 'staged', keepStaged: false }
        const pause = {
            why: 'edit' as const,
            isUntouched: true,
            canSplit: true,
            headMessage: { summary: '', description: '' }
        }
        expect(
            stashAffectsOperation(
                { kind: 'rebase', pause },
                planStash(everything, current),
                everything,
                current
            )
        ).toBe(false)

        repository.git('reset', '-q')
        const unstagedOnly = await readRepositoryStatus(target())
        const request = { message: '', files: ['a.txt'], keepStaged: false }
        expect(
            stashAffectsOperation({ kind: 'rebase' }, planStash(request, unstagedOnly), request, unstagedOnly)
        ).toBe(false)
    })
})
