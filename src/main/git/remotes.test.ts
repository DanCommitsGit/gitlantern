import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
    addRemoteAction,
    editRemoteActions,
    fetchRemoteAction,
    formatCommand,
    removeRemoteAction,
    type GitAction
} from '../../shared/git-actions'
import { isValidRemoteName, parseRemoteConfig, readRemotes, remoteOfBranch } from './remotes'
import { runAction } from './run-action'
import {
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('parseRemoteConfig', () => {
    it('reads remote and branch names that hold dots, keeping the first URL of a remote', () => {
        const output = [
            'remote.my.server.url\nhttps://example.com/a.git',
            'remote.my.server.url\nhttps://example.com/b.git',
            'branch.release.1.remote\nmy.server',
            'url.https://example.com/.insteadof\nwork:',
            ''
        ].join('\0')

        expect(parseRemoteConfig(output)).toEqual({
            remotes: [{ name: 'my.server', url: 'https://example.com/a.git' }],
            branchRemotes: [{ branchName: 'release.1', remote: 'my.server' }],
            urlRewrites: [{ prefix: 'work:', base: 'https://example.com/' }]
        })
    })
})

describe('remoteOfBranch', () => {
    it('picks the longest remote name the branch starts with', () => {
        expect(remoteOfBranch('team/fork/main', ['team', 'team/fork'])).toBe('team/fork')
        expect(remoteOfBranch('team/main', ['team', 'team/fork'])).toBe('team')
        expect(remoteOfBranch('other/main', ['team'])).toBeUndefined()
    })
})

describe('remotes', () => {
    let origin: ReturnType<typeof createBareRemote>
    let backup: ReturnType<typeof createBareRemote>
    let local: TestRepository
    let gitPath: string

    const inLocal = (): { gitPath: string; repositoryPath: string } => ({
        gitPath,
        repositoryPath: local.path
    })
    const run = (action: GitAction): ReturnType<typeof runAction> => runAction(inLocal(), action)

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    beforeEach(() => {
        origin = createBareRemote()
        backup = createBareRemote()
        local = createTestRepository()
        local.git('remote', 'add', 'origin', origin.path)
        local.git('commit', '-q', '--allow-empty', '-m', 'First')
        local.git('push', '-q', '-u', 'origin', 'main')
        local.git('push', '-q', origin.path, 'main:fix')
        local.git('fetch', '-q', 'origin')
    })

    afterEach(() => {
        local.remove()
        origin.remove()
        backup.remove()
    })

    it('reads each remote with its URL, its branches and the local branches that track it', async () => {
        expect(await readRemotes(inLocal())).toEqual([
            {
                name: 'origin',
                url: origin.path,
                connectionUrl: origin.path,
                branches: [
                    { name: 'origin/fix', committedAt: expect.any(Number) },
                    { name: 'origin/main', committedAt: expect.any(Number) }
                ],
                trackingBranchNames: ['main']
            }
        ])
    })

    it('reads the URL git connects to by its insteadOf settings, the longest prefix winning', async () => {
        local.git('config', 'url.https://example.com/.insteadOf', 'work:')
        local.git('config', 'url.https://example.com/team/.insteadOf', 'work:team/')
        local.git('remote', 'set-url', 'origin', 'work:team/app.git')

        expect(await readRemotes(inLocal())).toMatchObject([
            { url: 'work:team/app.git', connectionUrl: 'https://example.com/team/app.git' }
        ])
    })

    it('reads no remotes in a repository without any', async () => {
        local.git('remote', 'remove', 'origin')

        expect(await readRemotes(inLocal())).toEqual([])
    })

    it('adds a remote and fetches only from it', async () => {
        local.git('push', '-q', backup.path, 'main:saved')

        expect(await run(addRemoteAction('backup', backup.path))).toMatchObject({
            exitCode: 0,
            typedCommand: formatCommand(['remote', 'add', 'backup', backup.path])
        })
        expect(await run(fetchRemoteAction('backup'))).toMatchObject({
            exitCode: 0,
            typedCommand: 'git fetch backup'
        })

        const backupRemote = (await readRemotes(inLocal())).find((remote) => remote.name === 'backup')
        expect(backupRemote?.branches.map((branch) => branch.name)).toEqual(['backup/saved'])
    })

    it('renames a remote and changes its URL, carrying tracking branches over', async () => {
        const [remote] = await readRemotes(inLocal())
        for (const action of editRemoteActions(remote, 'upstream', backup.path)) {
            expect(await run(action)).toMatchObject({ exitCode: 0 })
        }

        expect(await readRemotes(inLocal())).toMatchObject([
            {
                name: 'upstream',
                url: backup.path,
                branches: [{ name: 'upstream/fix' }, { name: 'upstream/main' }],
                trackingBranchNames: ['main']
            }
        ])
    })

    it('removes a remote with its remote-tracking branches and the upstream settings that point at it', async () => {
        expect(await run(removeRemoteAction('origin'))).toMatchObject({ exitCode: 0 })

        expect(await readRemotes(inLocal())).toEqual([])
        expect(local.git('for-each-ref', 'refs/remotes/')).toBe('')
        expect(() => local.git('config', 'branch.main.remote')).toThrow()
    })

    it('keeps a token in a URL out of the recorded commands and output', async () => {
        const record = await run(addRemoteAction('hosted', 'https://name:token@example.com/repo.git'))

        expect(record.exitCode).toBe(0)
        expect(JSON.stringify(record)).not.toContain('token')
        expect(local.git('config', 'remote.hosted.url').trim()).toBe(
            'https://name:token@example.com/repo.git'
        )
    })

    it('accepts remote names git accepts', async () => {
        expect(await isValidRemoteName(inLocal(), 'team/fork')).toBe(true)
        expect(await isValidRemoteName(inLocal(), 'a b')).toBe(false)
        expect(await isValidRemoteName(inLocal(), '-x')).toBe(false)
    })
})
