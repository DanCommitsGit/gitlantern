import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { forcePushAction } from '../../shared/git-actions'
import { readRemoteOnlyCommits } from './remote-only-commits'
import { runAction } from './run-action'
import {
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

const ORIGIN_MAIN = { remote: 'origin', branchName: 'main' }

describe('force push', () => {
    let remote: ReturnType<typeof createBareRemote>
    let local: TestRepository
    let colleague: TestRepository
    let gitPath: string

    function inLocal(): { gitPath: string; repositoryPath: string } {
        return { gitPath, repositoryPath: local.path }
    }

    function remoteSubjects(branchName = 'main'): string[] {
        return local.git('--git-dir', remote.path, 'log', '--format=%s', branchName).trim().split('\n')
    }

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    beforeEach(() => {
        remote = createBareRemote()
        local = createTestRepository()
        local.git('remote', 'add', 'origin', remote.path)
        local.git('commit', '-q', '--allow-empty', '-m', 'First')
        local.git('push', '-q', '-u', 'origin', 'main')
    })

    afterEach(() => {
        colleague?.remove()
        local.remove()
        remote.remove()
    })

    it('replaces a pushed commit that was amended here', async () => {
        const pushedShortHash = local.git('rev-parse', '--short', 'HEAD').trim()
        local.git('commit', '-q', '--amend', '--allow-empty', '-m', 'First, amended')

        const remoteOnly = await readRemoteOnlyCommits(inLocal())
        expect(remoteOnly).toEqual({
            commits: [{ shortHash: pushedShortHash, summary: 'First' }],
            replacedHere: true,
            headShortHash: local.git('rev-parse', '--short', 'HEAD').trim(),
            upstreamTarget: ORIGIN_MAIN
        })

        const record = await runAction(inLocal(), forcePushAction(ORIGIN_MAIN, true))
        expect(record).toMatchObject({
            exitCode: 0,
            typedCommand: 'git push --force-with-lease --force-if-includes origin HEAD:main'
        })
        expect(remoteSubjects()).toEqual(['First, amended'])
    })

    it('leaves other branches alone when push.default is matching', async () => {
        local.git('switch', '-q', '-c', 'other')
        local.git('commit', '-q', '--allow-empty', '-m', 'Other')
        local.git('push', '-q', '-u', 'origin', 'other')
        local.git('reset', '-q', '--hard', 'HEAD~1')
        local.git('switch', '-q', 'main')
        local.git('commit', '-q', '--amend', '--allow-empty', '-m', 'First, amended')
        local.git('config', 'push.default', 'matching')

        const record = await runAction(inLocal(), forcePushAction(ORIGIN_MAIN, true))

        expect(record.exitCode).toBe(0)
        expect(remoteSubjects('other')).toEqual(['Other', 'First'])
    })

    describe('when someone else pushed a commit', () => {
        beforeEach(() => {
            colleague = createTestRepository()
            colleague.git('remote', 'add', 'origin', remote.path)
            colleague.git('pull', '-q', 'origin', 'main')
            colleague.git('commit', '-q', '--allow-empty', '-m', 'Theirs')
            colleague.git('push', '-q', 'origin', 'main')
            local.git('commit', '-q', '--allow-empty', '-m', 'Mine')
            local.git('fetch', '-q')
        })

        it("says the commit wasn't replaced here", async () => {
            const remoteOnly = await readRemoteOnlyCommits(inLocal())

            expect(remoteOnly.commits.map((commit) => commit.summary)).toEqual(['Theirs'])
            expect(remoteOnly.replacedHere).toBe(false)
        })

        it('refuses with --force-if-includes', async () => {
            const record = await runAction(inLocal(), forcePushAction(ORIGIN_MAIN, true))

            expect(record.exitCode).not.toBe(0)
            expect(remoteSubjects()).toEqual(['Theirs', 'First'])
        })

        it('overwrites the commit without it', async () => {
            const record = await runAction(inLocal(), forcePushAction(ORIGIN_MAIN, false))

            expect(record).toMatchObject({
                exitCode: 0,
                typedCommand: 'git push --force-with-lease origin HEAD:main'
            })
            expect(remoteSubjects()).toEqual(['Mine', 'First'])
        })
    })
})
