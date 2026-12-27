import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from '../git/test-repository'
import { checkPush, type PushCheck } from './push-check'

describe('checkPush', () => {
    let remote: ReturnType<typeof createBareRemote>
    let local: TestRepository
    let gitPath: string

    function check(...gitArguments: string[]): Promise<PushCheck> {
        return checkPush({ gitPath, repositoryPath: local.path }, gitArguments)
    }

    function remoteRefs(): string {
        return local.git('ls-remote', 'origin')
    }

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    // origin's main has a commit that the local main replaced, and origin has a branch extra.
    beforeEach(() => {
        remote = createBareRemote()
        local = createTestRepository()
        local.git('remote', 'add', 'origin', remote.path)
        local.git('commit', '-q', '--allow-empty', '-m', 'First')
        local.git('push', '-q', '-u', 'origin', 'main')
        local.git('push', '-q', 'origin', 'main:extra')
        local.git('commit', '-q', '--amend', '--allow-empty', '-m', 'Replaced')
    })

    afterEach(() => {
        local.remove()
        remote.remove()
    })

    it.each([
        [['push', 'origin', '+main'], ['main'], []],
        [['push', '-q', '--force'], ['main'], []],
        [['push', '--force-w'], ['main'], []],
        [['push', 'origin', ':extra'], [], ['extra']],
        [['push', '--mirror', 'origin'], ['main'], ['extra']],
        [['push', '--prune', 'origin', 'refs/heads/*:refs/heads/*'], [], ['extra']],
        [['push', '--no-dry-run', '--no-porcelain', '-f'], ['main'], []],
        [['push', '-f', 'origin', '--', 'main'], ['main'], []],
        [['-c', 'push.default=current', 'push', '-f'], ['main'], []]
    ])('reads %j without sending anything', async (gitArguments, overwritten, deleted) => {
        const before = remoteRefs()

        await expect(check(...gitArguments)).resolves.toEqual({
            isAnswered: true,
            overwritten,
            deleted,
            remote: 'origin'
        })
        expect(remoteRefs()).toBe(before)
    })

    it('stays a dry run after an option that takes the next word as its value', async () => {
        const before = remoteRefs()

        await expect(check('push', '-f', '-o')).resolves.toMatchObject({ overwritten: ['main'] })
        expect(remoteRefs()).toBe(before)
    })

    // The remote takes no push options, so git refuses a dry run that sends one.
    it.each([
        [['push', '-f', '-o', 'x']],
        [['push', '-f', '--push-option=x']],
        [['-c', 'push.pushOption=x', 'push', '-f']]
    ])('leaves push options out of %j', async (gitArguments) => {
        await expect(check(...gitArguments)).resolves.toMatchObject({ overwritten: ['main'] })
    })

    it('leaves out a push option that the repository sets', async () => {
        local.git('config', 'push.pushOption', 'x')

        await expect(check('push', '-f')).resolves.toMatchObject({ overwritten: ['main'] })
    })

    it('reads a push typed as an alias', async () => {
        local.git('config', 'alias.pf', 'push --force')

        await expect(check('pf')).resolves.toMatchObject({ overwritten: ['main'] })
    })

    it.each([
        ['remote.origin.push', '+refs/heads/main:refs/heads/main'],
        ['remote.origin.mirror', 'true']
    ])('finds the overwrite that %s makes of a plain push', async (name, value) => {
        local.git('config', name, value)

        await expect(check('push', 'origin')).resolves.toMatchObject({ overwritten: ['main'] })
    })

    it('counts the refs git would still overwrite when it refuses another', async () => {
        local.git('switch', '-q', '-c', 'extra', 'main~0')
        local.git('commit', '-q', '--amend', '--allow-empty', '-m', 'Other')

        await expect(check('push', 'origin', '+main', 'extra')).resolves.toMatchObject({
            overwritten: ['main']
        })
    })

    it('says that a push git would reject loses nothing', async () => {
        await expect(check('push', 'origin', 'main')).resolves.toEqual({
            isAnswered: true,
            overwritten: [],
            deleted: [],
            remote: 'origin'
        })
    })

    it('says that a push with no refs to send loses nothing', async () => {
        local.git('config', 'remote.origin.push', 'refs/tags/*:refs/tags/*')

        await expect(check('push', 'origin')).resolves.toMatchObject({
            isAnswered: true,
            overwritten: [],
            deleted: []
        })
    })

    it('gives no answer when one of two addresses fails and the other loses nothing', async () => {
        local.git('remote', 'set-url', '--add', '--push', 'origin', remote.path)
        local.git('remote', 'set-url', '--add', '--push', 'origin', `${remote.path}-missing`)

        await expect(check('push', 'origin', 'main:new')).resolves.toMatchObject({
            isAnswered: false,
            reason: expect.stringContaining('does not appear to be a git repository')
        })
    })

    it.each([[['push', 'nowhere']], [['push', '--help']]])('gives no answer for %j', async (gitArguments) => {
        await expect(check(...gitArguments)).resolves.toMatchObject({ isAnswered: false })
    })
})
