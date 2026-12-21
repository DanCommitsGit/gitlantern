import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { fetchAction, pullAction, pushAction, type GitAction, type PullMode } from '../../shared/git-actions'
import { defaultPushRemoteOf, publishTargetOf, pushActionOf } from '../../shared/publish-target'
import { pullActionOf } from '../../shared/pull-target'
import { pushRemoteActionsOf, type PushRemoteChanges } from '../../shared/push-remote'
import type { RepositoryStatus } from '../../shared/repository-types'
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

    describe('with a remote set for pushing', () => {
        let backup: ReturnType<typeof createBareRemote>

        async function statusNow(): Promise<RepositoryStatus> {
            return readRepositoryStatus({ gitPath, repositoryPath: local.path })
        }

        async function setPushRemotes(changes: PushRemoteChanges): Promise<void> {
            for (const action of pushRemoteActionsOf(await statusNow(), changes)) {
                expect((await runIn(local, action)).exitCode).toBe(0)
            }
        }

        function remoteHead(remoteName: string): string {
            return local.git('ls-remote', remoteName, 'refs/heads/main').split('\t')[0]
        }

        beforeEach(() => {
            backup = createBareRemote()
            local.git('remote', 'add', 'backup', backup.path)
            commitFile(local, 'second.txt')
        })

        afterEach(() => backup.remove())

        it('sends a plain push to that remote and keeps the upstream', async () => {
            await setPushRemotes({ branch: 'backup' })
            const status = await statusNow()

            const record = await runIn(local, pushActionOf(status))

            expect(status).toMatchObject({ branchPushRemote: 'backup', upstream: 'origin/main' })
            expect(defaultPushRemoteOf(status)).toBe('backup')
            expect(record.exitCode).toBe(0)
            expect(remoteHead('backup')).toBe(local.git('rev-parse', 'HEAD').trim())
            expect(remoteHead('origin')).not.toBe(local.git('rev-parse', 'HEAD').trim())
            expect((await statusNow()).upstream).toBe('origin/main')
        })

        it('still pushes once to the upstream remote when it is chosen', async () => {
            await setPushRemotes({ branch: 'backup' })

            const record = await runIn(local, pushActionOf(await statusNow(), 'origin'))

            expect(record.typedCommand).toBe('git push --follow-tags origin main')
            expect(record.exitCode).toBe(0)
            expect(remoteHead('origin')).toBe(local.git('rev-parse', 'HEAD').trim())
        })

        it('follows the setting for all branches until the branch has its own', async () => {
            await setPushRemotes({ allBranches: 'backup' })
            expect(defaultPushRemoteOf(await statusNow())).toBe('backup')

            await setPushRemotes({ branch: 'origin' })
            const status = await statusNow()

            expect(status).toMatchObject({ branchPushRemote: 'origin', allBranchesPushRemote: 'backup' })
            expect(defaultPushRemoteOf(status)).toBe('origin')
        })

        it('removes a setting and ignores one that is already gone', async () => {
            await setPushRemotes({ branch: 'backup', allBranches: 'backup' })

            await setPushRemotes({ branch: null, allBranches: null })
            await setPushRemotes({ branch: null })
            const status = await statusNow()

            expect(status).toMatchObject({ branchPushRemote: null, allBranchesPushRemote: null })
            expect(defaultPushRemoteOf(status)).toBe('origin')
        })

        it('reads the setting of a branch whose name holds dots and capitals', async () => {
            local.git('switch', '-q', '-c', 'Release.v2')

            await setPushRemotes({ branch: 'backup' })
            const status = await statusNow()
            const record = await runIn(local, pushActionOf(status))

            expect(status.branchPushRemote).toBe('backup')
            expect(record.typedCommand).toBe('git push --follow-tags -u backup Release.v2')
            expect((await statusNow()).upstream).toBe('backup/Release.v2')
        })
    })

    it('pulls once from another remote and keeps the upstream', async () => {
        const backup = createBareRemote()
        try {
            local.git('remote', 'add', 'backup', backup.path)
            local.git('push', '-q', 'backup', 'main')
            const other = createTestRepository()
            try {
                other.git('remote', 'add', 'backup', backup.path)
                other.git('pull', '-q', 'backup', 'main')
                commitFile(other, 'from-backup.txt')
                other.git('push', '-q', 'backup', 'HEAD:main')
            } finally {
                other.remove()
            }
            const status = await readRepositoryStatus({ gitPath, repositoryPath: local.path })

            const record = await runIn(local, pullActionOf(status, 'fast-forward-only', 'backup'))

            expect(record.exitCode).toBe(0)
            expect(record.typedCommand).toBe('git pull --ff-only backup main')
            expect(local.git('log', '-1', '--format=%s').trim()).toBe('Add from-backup.txt')
            expect((await readRepositoryStatus({ gitPath, repositoryPath: local.path })).upstream).toBe(
                'origin/main'
            )
        } finally {
            backup.remove()
        }
    })

    it('fails to pull from a remote that has no branch of that name, and changes nothing', async () => {
        const backup = createBareRemote()
        try {
            local.git('remote', 'add', 'backup', backup.path)
            const head = local.git('rev-parse', 'HEAD').trim()
            const status = await readRepositoryStatus({ gitPath, repositoryPath: local.path })

            const record = await runIn(local, pullActionOf(status, 'fast-forward-only', 'backup'))

            expect(record.exitCode).not.toBe(0)
            expect(local.git('rev-parse', 'HEAD').trim()).toBe(head)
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
