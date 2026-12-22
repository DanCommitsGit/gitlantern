import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { pullAction, type PullMode } from '../../shared/git-actions'
import { pulledBranchOf, pullActionOf } from '../../shared/pull-target'
import { isDivergedPullRefusal, runPull } from './pull'
import { readRepositoryStatus } from './repository-status'
import {
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('isDivergedPullRefusal', () => {
    it('needs both the exit code and one of the two messages', () => {
        const output = 'From ../remote\nfatal: Not possible to fast-forward, aborting.'

        expect(isDivergedPullRefusal({ exitCode: 128, output })).toBe(true)
        expect(isDivergedPullRefusal({ exitCode: 1, output })).toBe(false)
        expect(isDivergedPullRefusal({ exitCode: 128, output: 'fatal: Could not read from remote' })).toBe(
            false
        )
    })
})

describe('pulling', () => {
    let remote: ReturnType<typeof createBareRemote>
    let local: TestRepository
    let colleague: TestRepository
    let gitPath: string

    function commitFile(repository: TestRepository, path: string): void {
        repository.writeFile(path, `${path}\n`)
        repository.git('add', '--', path)
        repository.git('commit', '-qm', `Add ${path}`)
    }

    async function pull(mode: PullMode | null, remoteName?: string): ReturnType<typeof runPull> {
        const repository = { gitPath, repositoryPath: local.path }
        const status = await readRepositoryStatus(repository)
        return runPull(repository, pullActionOf(status, mode, remoteName), pulledBranchOf(status, remoteName))
    }

    function parentsOfHead(): number {
        return local.git('rev-list', '--parents', '-1', 'HEAD').trim().split(' ').length - 1
    }

    // Both sides get a new commit, and the local repository hasn't fetched the colleague's.
    function diverge(): void {
        commitFile(colleague, 'theirs.txt')
        colleague.git('push', '-q', 'origin', 'main')
        commitFile(local, 'mine.txt')
    }

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    beforeEach(() => {
        remote = createBareRemote()
        local = createTestRepository()
        local.git('remote', 'add', 'origin', remote.path)
        commitFile(local, 'first.txt')
        local.git('push', '-qu', 'origin', 'main')

        colleague = createTestRepository()
        colleague.git('remote', 'add', 'origin', remote.path)
        colleague.git('pull', '-q', 'origin', 'main')
    })

    afterEach(() => {
        colleague.remove()
        local.remove()
        remote.remove()
    })

    it('fast-forwards with a plain git pull', async () => {
        commitFile(colleague, 'theirs.txt')
        colleague.git('push', '-q', 'origin', 'main')

        const { record, diverged } = await pull(null)

        expect(record).toMatchObject({ typedCommand: 'git pull', exitCode: 0 })
        expect(diverged).toBeNull()
        expect(local.git('log', '-1', '--format=%s').trim()).toBe('Add theirs.txt')
    })

    it.each([
        ['no setting', []],
        ['pull.ff=only', [['pull.ff', 'only']]],
        [
            'merge.ff=only',
            [
                ['pull.rebase', 'false'],
                ['merge.ff', 'only']
            ]
        ]
    ])('reports a refusal of diverged branches with %s, and changes nothing', async (_name, settings) => {
        for (const [key, value] of settings) local.git('config', key, value)
        diverge()
        const head = local.git('rev-parse', 'HEAD')

        const { record, diverged } = await pull(null)

        expect(record.exitCode).toBe(128)
        expect(diverged).toEqual({ remoteBranch: 'origin/main', ahead: 1, behind: 1 })
        expect(local.git('rev-parse', 'HEAD')).toBe(head)
    })

    it.each<[PullMode, number]>([
        ['merge', 2],
        ['rebase', 1]
    ])('pulls by %s when pull.ff and merge.ff are only', async (mode, parents) => {
        local.git('config', 'pull.ff', 'only')
        local.git('config', 'merge.ff', 'only')
        diverge()

        const { record } = await pull(mode)

        expect(record.exitCode).toBe(0)
        expect(parentsOfHead()).toBe(parents)
    })

    it('reports a refusal from another remote, then merges from that remote', async () => {
        const backup = createBareRemote()
        try {
            local.git('remote', 'add', 'backup', backup.path)
            commitFile(colleague, 'from-backup.txt')
            colleague.git('push', '-q', backup.path, 'main')
            commitFile(local, 'mine.txt')

            const refused = await pull(null, 'backup')
            const merged = await pull('merge', 'backup')

            expect(refused.diverged).toEqual({ remoteBranch: 'backup/main', ahead: 1, behind: 1 })
            expect(merged.record).toMatchObject({
                typedCommand: 'git pull --no-rebase --ff backup main',
                exitCode: 0
            })
            expect(parentsOfHead()).toBe(2)
        } finally {
            backup.remove()
        }
    })

    it('reports a failed fetch on a diverged branch as an error', async () => {
        diverge()
        local.git('fetch', '-q')
        local.git('remote', 'set-url', 'origin', `${remote.path}-missing`)

        const { record, diverged } = await pull(null)

        expect(record.exitCode).not.toBe(0)
        expect(diverged).toBeNull()
    })

    describe('when git would open an editor', () => {
        let editor: string | undefined

        // An editor that fails, so a pull that opens it fails too.
        beforeEach(() => {
            editor = process.env['GIT_EDITOR']
            process.env['GIT_EDITOR'] = 'false'
            local.git('config', 'sequence.editor', 'false')
            diverge()
        })

        afterEach(() => {
            if (editor === undefined) delete process.env['GIT_EDITOR']
            else process.env['GIT_EDITOR'] = editor
        })

        it('finishes an interactive rebase set by pull.rebase', async () => {
            local.git('config', 'pull.rebase', 'interactive')

            const { record } = await pull(null)

            expect(record.exitCode).toBe(0)
            expect(parentsOfHead()).toBe(1)
        })

        it('keeps the merge message when a merge option asks to edit it', async () => {
            local.git('config', 'pull.rebase', 'false')
            local.git('config', 'branch.main.mergeOptions', '--edit')

            const { record } = await pull(null)

            expect(record.exitCode).toBe(0)
            expect(record.typedCommand).toBe(`git ${pullAction(null).typedArguments.join(' ')}`)
            expect(parentsOfHead()).toBe(2)
        })
    })
})
