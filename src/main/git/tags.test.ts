import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
    createTagAction,
    deleteRemoteTagAction,
    deleteTagAction,
    pushAction,
    pushTagAction,
    type GitAction
} from '../../shared/git-actions'
import { isValidTagName, readRemoteTagNames, readTags } from './tags'
import { runAction } from './run-action'
import {
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('tags', () => {
    let remote: ReturnType<typeof createBareRemote>
    let local: TestRepository
    let gitPath: string
    let firstCommit: string
    let secondCommit: string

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
        remote = createBareRemote()
        local = createTestRepository()
        local.git('remote', 'add', 'origin', remote.path)
        local.git('commit', '-q', '--allow-empty', '-m', 'First')
        firstCommit = local.git('rev-parse', 'HEAD').trim()
        process.env['GIT_COMMITTER_DATE'] = '2026-02-01T00:00:00Z'
        local.git('commit', '-q', '--allow-empty', '-m', 'Second')
        process.env['GIT_COMMITTER_DATE'] = '2026-01-01T00:00:00Z'
        secondCommit = local.git('rev-parse', 'HEAD').trim()
        local.git('push', '-q', '-u', 'origin', 'main')
    })

    afterEach(() => {
        local.remove()
        remote.remove()
    })

    it('makes a lightweight tag on a commit', async () => {
        const record = await run(createTagAction({ name: 'v1', commitHash: firstCommit, message: null }))

        expect(record).toMatchObject({ exitCode: 0, typedCommand: `git tag v1 ${firstCommit.slice(0, 7)}` })
        expect(await readTags(inLocal())).toEqual([
            { name: 'v1', commitHash: firstCommit, isAnnotated: false, subject: '', createdAt: 1767225600 }
        ])
    })

    it('makes an annotated tag with a message of several lines, without an editor', async () => {
        const record = await run(
            createTagAction({ name: 'v2', commitHash: secondCommit, message: 'Second release\n\nNotes' })
        )

        expect(record.exitCode).toBe(0)
        expect(record.typedCommand).toBe(
            `git tag -a v2 -m "Second release\n\nNotes" ${secondCommit.slice(0, 7)}`
        )
        expect(await readTags(inLocal())).toEqual([
            {
                name: 'v2',
                commitHash: secondCommit,
                isAnnotated: true,
                subject: 'Second release',
                createdAt: 1767225600
            }
        ])
        expect(local.git('cat-file', '-p', 'v2')).toContain('Second release\n\nNotes\n')
    })

    it('lists the newest tag first', async () => {
        await run(createTagAction({ name: 'old', commitHash: firstCommit, message: null }))
        await run(createTagAction({ name: 'new', commitHash: secondCommit, message: null }))

        expect((await readTags(inLocal())).map((tag) => tag.name)).toEqual(['new', 'old'])
    })

    it('refuses a tag name that is already taken', async () => {
        await run(createTagAction({ name: 'v1', commitHash: firstCommit, message: null }))

        const record = await run(createTagAction({ name: 'v1', commitHash: secondCommit, message: null }))

        expect(record.exitCode).not.toBe(0)
        expect(local.git('rev-parse', 'v1').trim()).toBe(firstCommit)
    })

    it('checks tag names the way git does', async () => {
        expect(await isValidTagName(inLocal(), 'v1.2.3')).toBe(true)
        expect(await isValidTagName(inLocal(), 'release/2026')).toBe(true)
        for (const name of ['', '-v1', 'a..b', 'has space', 'end.lock', 'v1/', 'a~b']) {
            expect(await isValidTagName(inLocal(), name)).toBe(false)
        }
    })

    it('pushes one tag even when a branch has the same name', async () => {
        await run(createTagAction({ name: 'v1', commitHash: firstCommit, message: null }))
        local.git('branch', 'v1', secondCommit)

        const record = await run(pushTagAction('origin', 'v1'))

        expect(record).toMatchObject({ exitCode: 0, typedCommand: 'git push origin tag v1' })
        expect(await readRemoteTagNames(inLocal(), 'origin')).toEqual(new Set(['v1']))
        expect(local.git('ls-remote', '--heads', 'origin').trim()).not.toContain('refs/heads/v1')
    })

    it('sends annotated tags with Push, and leaves lightweight ones', async () => {
        await run(createTagAction({ name: 'annotated', commitHash: secondCommit, message: 'Release' }))
        await run(createTagAction({ name: 'lightweight', commitHash: secondCommit, message: null }))
        local.git('commit', '-q', '--allow-empty', '-m', 'Third')

        const record = await run(pushAction(null))

        expect(record).toMatchObject({ exitCode: 0, typedCommand: 'git push --follow-tags' })
        expect(await readRemoteTagNames(inLocal(), 'origin')).toEqual(new Set(['annotated']))
    })

    it('deletes a tag here and on the remote', async () => {
        await run(createTagAction({ name: 'v1', commitHash: firstCommit, message: null }))
        await run(pushTagAction('origin', 'v1'))

        expect(await run(deleteRemoteTagAction('origin', 'v1'))).toMatchObject({
            exitCode: 0,
            typedCommand: 'git push --delete origin refs/tags/v1'
        })
        expect(await run(deleteTagAction('v1'))).toMatchObject({ exitCode: 0, typedCommand: 'git tag -d v1' })
        expect(await readTags(inLocal())).toEqual([])
        expect(await readRemoteTagNames(inLocal(), 'origin')).toEqual(new Set())
    })

    it('rejects when the remote can not be reached', async () => {
        local.git('remote', 'add', 'gone', `${remote.path}-missing`)

        await expect(readRemoteTagNames(inLocal(), 'gone')).rejects.toThrow()
    })
})
