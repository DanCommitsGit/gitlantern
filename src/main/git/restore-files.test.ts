import { existsSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { RepositoryStatus } from '../../shared/repository-types'
import { readRepositoryStatus } from './repository-status'
import { restoreFiles } from './restore-files'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('restoreFiles', () => {
    let repository: TestRepository
    let gitPath: string
    let trashedPaths: string[]

    async function restore(paths: string[]): ReturnType<typeof restoreFiles> {
        const gitRepository = { gitPath, repositoryPath: repository.path }
        return restoreFiles(gitRepository, await readRepositoryStatus(gitRepository), paths, async (path) => {
            trashedPaths.push(path)
            rmSync(path)
        })
    }

    function contentsOf(path: string): string {
        return readFileSync(join(repository.path, path), 'utf8')
    }

    function commitFile(path: string, contents: string): void {
        repository.writeFile(path, contents)
        repository.git('add', '--', path)
        repository.git('commit', '-qm', `Add ${path}`)
    }

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    beforeEach(() => {
        repository = createTestRepository()
        trashedPaths = []
    })

    afterEach(() => {
        repository.remove()
    })

    it('restores only the named file, even when its name is a pattern or looks like a flag', async () => {
        commitFile('a[1].txt', 'a\n')
        commitFile('a1.txt', 'a\n')
        commitFile('--force', 'a\n')
        repository.writeFile('a[1].txt', 'changed\n')
        repository.writeFile('a1.txt', 'changed\n')
        repository.writeFile('--force', 'changed\n')

        const record = await restore(['a[1].txt', '--force'])

        expect(record?.exitCode).toBe(0)
        expect(record?.typedCommand).toBe('git restore "a[1].txt" --force')
        expect(contentsOf('a[1].txt')).toBe('a\n')
        expect(contentsOf('--force')).toBe('a\n')
        expect(contentsOf('a1.txt')).toBe('changed\n')
    })

    it('brings back a deleted file', async () => {
        commitFile('a.txt', 'a\n')
        rmSync(join(repository.path, 'a.txt'))

        await restore(['a.txt'])

        expect(contentsOf('a.txt')).toBe('a\n')
    })

    it('keeps the staged part of a partly staged file', async () => {
        commitFile('a.txt', 'a\n')
        repository.writeFile('a.txt', 'staged\n')
        repository.git('add', '--', 'a.txt')
        repository.writeFile('a.txt', 'unstaged\n')

        await restore(['a.txt'])

        expect(contentsOf('a.txt')).toBe('staged\n')
        expect(repository.git('diff', '--cached', '--name-only').trim()).toBe('a.txt')
    })

    it('restores a staged new file in a repository without commits', async () => {
        repository.writeFile('a.txt', 'staged\n')
        repository.git('add', '--', 'a.txt')
        repository.writeFile('a.txt', 'unstaged\n')

        const record = await restore(['a.txt'])

        expect(record?.exitCode).toBe(0)
        expect(contentsOf('a.txt')).toBe('staged\n')
    })

    it('moves a new file to the trash without running git', async () => {
        repository.writeFile('folder/new.txt', 'new\n')

        const record = await restore(['folder/new.txt'])

        expect(record).toBeNull()
        expect(trashedPaths).toEqual([join(repository.path, 'folder', 'new.txt')])
    })

    it('leaves new files alone when git fails', async () => {
        commitFile('a.txt', 'a\n')
        repository.writeFile('a.txt', 'changed\n')
        repository.writeFile('new.txt', 'new\n')
        repository.writeFile('.git/index.lock', '')

        const record = await restore(['a.txt', 'new.txt'])

        expect(record?.exitCode).not.toBe(0)
        expect(trashedPaths).toEqual([])
        expect(existsSync(join(repository.path, 'new.txt'))).toBe(true)
    })

    it('moves a file with only its name in the index to the trash and out of the index', async () => {
        commitFile('a.txt', 'a\n')
        repository.writeFile('new.txt', 'new\n')
        repository.git('add', '--intent-to-add', '--', 'new.txt')

        const record = await restore(['new.txt'])

        expect(record?.exitCode).toBe(0)
        expect(trashedPaths).toEqual([join(repository.path, 'new.txt')])
        expect(repository.git('status', '--porcelain')).toBe('')
    })

    it('brings back the old path of a renamed file that is not staged', async () => {
        commitFile('old.txt', 'contents\n')
        renameSync(join(repository.path, 'old.txt'), join(repository.path, 'new.txt'))
        repository.git('add', '--intent-to-add', '--', 'new.txt')

        const record = await restore(['new.txt'])

        expect(record?.exitCode).toBe(0)
        expect(contentsOf('old.txt')).toBe('contents\n')
        expect(repository.git('status', '--porcelain')).toBe('')
    })

    it('names the file it could not move to the trash', async () => {
        repository.writeFile('new.txt', 'new\n')
        const gitRepository = { gitPath, repositoryPath: repository.path }
        const status = await readRepositoryStatus(gitRepository)

        await expect(
            restoreFiles(gitRepository, status, ['new.txt'], () => Promise.reject(new Error('no trash')))
        ).rejects.toThrow(/^Couldn't move new.txt to the (Recycle Bin|Trash)$/)
    })

    it.each([
        ['a file that is not in the Unstaged list', 'other.txt'],
        ['a file in conflict', 'conflict.txt']
    ])('refuses %s', async (_description, path) => {
        const status: RepositoryStatus = {
            branchName: 'main',
            hasCommits: true,
            headHash: null,
            upstream: null,
            remotes: [],
            branchPushRemote: null,
            allBranchesPushRemote: null,
            unstaged: [{ path: 'conflict.txt', status: 'U' }],
            staged: [{ path: 'other.txt', status: 'M' }],
            operation: null,
            bisect: null
        }

        await expect(
            restoreFiles({ gitPath, repositoryPath: repository.path }, status, [path], async () => {})
        ).rejects.toThrow(`${path} has no changes to restore`)
    })
})
