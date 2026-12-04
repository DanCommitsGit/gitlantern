import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { readGitFolders } from './git/git-folders'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './git/test-repository'
import { outermostFolders, watchFolders } from './repository-watcher'

const QUICK_TIMING = { quietMilliseconds: 50, minimumGapMilliseconds: 0 }

describe('outermostFolders', () => {
    it('drops folders inside another one and repeats of the same folder', () => {
        const repository = join(tmpdir(), 'repository')
        const elsewhere = join(tmpdir(), 'elsewhere')
        const lookalike = join(tmpdir(), 'repository-2')

        expect(
            outermostFolders([
                repository,
                join(repository, '.git'),
                elsewhere,
                join(elsewhere, 'worktrees', 'feature'),
                lookalike,
                repository
            ])
        ).toEqual([repository, elsewhere, lookalike])
    })
})

describe('watchFolders', () => {
    let repository: TestRepository
    let worktreePath: string
    let stopWatching: (() => void) | undefined

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(() => {
        repository = createTestRepository()
        repository.git('commit', '--allow-empty', '-qm', 'First')
        worktreePath = join(
            realpathSync.native(mkdtempSync(join(tmpdir(), 'gitlantern-worktree-'))),
            'feature'
        )
        repository.git('worktree', 'add', '-q', '-b', 'feature', worktreePath)
    })

    afterEach(() => {
        // A watched folder can't be removed on Windows.
        stopWatching?.()
        stopWatching = undefined
        rmSync(join(worktreePath, '..'), { recursive: true, force: true, maxRetries: 5 })
        repository.remove()
    })

    it("reports a commit made in the main checkout to a linked worktree's watcher", async () => {
        const gitFolders = await readGitFolders({ gitPath: testGitPath(), repositoryPath: worktreePath })
        expect(gitFolders).toContain(join(repository.path, '.git'))

        const onChange = vi.fn()
        stopWatching = watchFolders([worktreePath, ...gitFolders], onChange, () => {}, QUICK_TIMING)
        repository.git('commit', '--allow-empty', '-qm', 'Second')

        await vi.waitFor(() => expect(onChange).toHaveBeenCalled(), { timeout: 5000 })
    })

    it('reports a burst of changes once', async () => {
        const onChange = vi.fn()
        stopWatching = watchFolders([repository.path], onChange, () => {}, {
            quietMilliseconds: 300,
            minimumGapMilliseconds: 0
        })
        for (let index = 0; index < 5; index++) repository.writeFile(`file-${index}.txt`, 'text\n')

        await vi.waitFor(() => expect(onChange).toHaveBeenCalled(), { timeout: 5000 })
        await new Promise((resolve) => setTimeout(resolve, 500))
        expect(onChange).toHaveBeenCalledOnce()
    })
})
