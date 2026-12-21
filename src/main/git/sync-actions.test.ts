import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { fetchAction, pullAction, pushAction, type GitAction, type PullMode } from '../../shared/git-actions'
import { publishTargetOf, pushActionOf } from '../../shared/publish-target'
import { isSignInFailure } from '../../shared/sign-in-failure'
import { readBranches } from './branches'
import { readRepositoryStatus } from './repository-status'
import { runAction } from './run-action'
import {
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('fetch, pull and push', () => {
    let remote: ReturnType<typeof createBareRemote>
    let local: TestRepository
    let colleague: TestRepository
    let gitPath: string

    function runIn(repository: TestRepository, action: GitAction): ReturnType<typeof runAction> {
        return runAction({ gitPath, repositoryPath: repository.path }, action)
    }

    function commitFile(repository: TestRepository, path: string): void {
        repository.writeFile(path, `${path}\n`)
        repository.git('add', '--', path)
        repository.git('commit', '-qm', `Add ${path}`)
    }

    async function publish(repository: TestRepository): Promise<void> {
        const status = await readRepositoryStatus({ gitPath, repositoryPath: repository.path })
        await runIn(repository, pushAction(publishTargetOf(status)))
    }

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    // The colleague's clone follows the same remote as the local repository.
    beforeEach(async () => {
        remote = createBareRemote()
        local = createTestRepository()
        local.git('remote', 'add', 'origin', remote.path)
        commitFile(local, 'first.txt')
        await publish(local)

        colleague = createTestRepository()
        colleague.git('remote', 'add', 'origin', remote.path)
        colleague.git('pull', '-q', 'origin', 'main')
        colleague.git('branch', '--set-upstream-to=origin/main')
    })

    afterEach(() => {
        colleague.remove()
        local.remove()
        remote.remove()
    })

    it('publishes a branch and makes the remote its upstream', async () => {
        const status = await readRepositoryStatus({ gitPath, repositoryPath: local.path })

        expect(status.upstream).toBe('origin/main')
        expect(status.remotes).toEqual(['origin'])
        expect(publishTargetOf(status)).toBeNull()
    })

    it('publishes to origin when there are other remotes too', async () => {
        local.git('remote', 'add', 'another', remote.path)
        local.git('switch', '-q', '-c', 'feature')

        const status = await readRepositoryStatus({ gitPath, repositoryPath: local.path })

        expect(publishTargetOf(status)).toEqual({ remote: 'origin', branchName: 'feature' })
    })

    it('pushes new commits to the upstream', async () => {
        commitFile(local, 'second.txt')

        const record = await runIn(local, pushAction(null))

        expect(record.exitCode).toBe(0)
        expect(record.typedCommand).toBe('git push --follow-tags')
        colleague.git('pull', '-q')
        expect(colleague.git('log', '-1', '--format=%s').trim()).toBe('Add second.txt')
    })

    it('pushes once to another remote and keeps the upstream', async () => {
        const backup = createBareRemote()
        try {
            local.git('remote', 'add', 'backup', backup.path)
            commitFile(local, 'second.txt')
            const status = await readRepositoryStatus({ gitPath, repositoryPath: local.path })

            const record = await runIn(local, pushActionOf(status, 'backup'))

            expect(record.exitCode).toBe(0)
            expect(record.typedCommand).toBe('git push --follow-tags backup main')
            expect(local.git('ls-remote', 'backup', 'refs/heads/main').split('\t')[0]).toBe(
                local.git('rev-parse', 'HEAD').trim()
            )
            const after = await readRepositoryStatus({ gitPath, repositoryPath: local.path })
            expect(after.upstream).toBe('origin/main')
        } finally {
            backup.remove()
        }
    })

    it('publishes a new branch to the chosen remote', async () => {
        const backup = createBareRemote()
        try {
            local.git('remote', 'add', 'backup', backup.path)
            local.git('switch', '-q', '-c', 'feature')
            commitFile(local, 'feature.txt')
            const status = await readRepositoryStatus({ gitPath, repositoryPath: local.path })

            const record = await runIn(local, pushActionOf(status, 'backup'))

            expect(record.exitCode).toBe(0)
            const after = await readRepositoryStatus({ gitPath, repositoryPath: local.path })
            expect(after.upstream).toBe('backup/feature')
        } finally {
            backup.remove()
        }
    })

    it('rejects a push when the remote has newer commits', async () => {
        commitFile(colleague, 'theirs.txt')
        await runIn(colleague, pushAction(null))
        commitFile(local, 'mine.txt')

        const record = await runIn(local, pushAction(null))

        expect(record.exitCode).not.toBe(0)
        expect(record.output).not.toBe('')
    })

    it('fetches new commits without moving the branch', async () => {
        commitFile(colleague, 'theirs.txt')
        await runIn(colleague, pushAction(null))

        const record = await runIn(local, fetchAction())

        expect(record.exitCode).toBe(0)
        const [main] = await readBranches({ gitPath, repositoryPath: local.path })
        expect(main).toMatchObject({ name: 'main', ahead: 0, behind: 1 })
    })

    it('pulls new commits by fast-forward', async () => {
        commitFile(colleague, 'theirs.txt')
        await runIn(colleague, pushAction(null))

        const record = await runIn(local, pullAction('fast-forward-only'))

        expect(record.exitCode).toBe(0)
        expect(local.git('log', '-1', '--format=%s').trim()).toBe('Add theirs.txt')
    })

    it('refuses a fast-forward pull of diverged branches and changes nothing', async () => {
        commitFile(colleague, 'theirs.txt')
        await runIn(colleague, pushAction(null))
        commitFile(local, 'mine.txt')
        const headBefore = local.git('rev-parse', 'HEAD')

        const record = await runIn(local, pullAction('fast-forward-only'))

        expect(record.exitCode).not.toBe(0)
        expect(local.git('rev-parse', 'HEAD')).toBe(headBefore)
    })

    it.each<[PullMode, number]>([
        ['merge', 2],
        ['rebase', 1]
    ])('pulls diverged branches by %s', async (mode, parentsOfNewestCommit) => {
        commitFile(colleague, 'theirs.txt')
        await runIn(colleague, pushAction(null))
        commitFile(local, 'mine.txt')

        const record = await runIn(local, pullAction(mode))

        expect(record.exitCode).toBe(0)
        expect(local.git('rev-list', '--parents', '-1', 'HEAD').trim().split(' ')).toHaveLength(
            parentsOfNewestCommit + 1
        )
        const [main] = await readBranches({ gitPath, repositoryPath: local.path })
        expect(main).toMatchObject({ behind: 0, ahead: mode === 'merge' ? 2 : 1 })
    })

    it('records a failure when the remote cannot be reached', async () => {
        local.git('remote', 'set-url', 'origin', 'https://127.0.0.1:9/never.git')

        const record = await runIn(local, fetchAction())

        expect(record.exitCode).not.toBe(0)
        expect(isSignInFailure(record.output)).toBe(false)
    })

    it('fails instead of asking for a password when the remote needs one', async () => {
        const server = createServer((_request, response) => {
            response.writeHead(401, { 'WWW-Authenticate': 'Basic realm="test"' }).end()
        })
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
        try {
            const port = (server.address() as AddressInfo).port
            local.git('remote', 'set-url', 'origin', `http://127.0.0.1:${port}/private.git`)

            const record = await runIn(local, fetchAction())

            expect(record.exitCode).not.toBe(0)
            expect(record.output).toContain('terminal prompts disabled')
            expect(isSignInFailure(record.output)).toBe(true)
        } finally {
            server.close()
        }
    })
})
