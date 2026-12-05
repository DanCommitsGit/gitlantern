import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { CommitOption, CommitRequest } from '../../shared/commit-options'
import { commitAction, formatCommand } from '../../shared/git-actions'
import { requireCommitRequest } from '../ipc-validation'
import { readLastCommit, splitCommitMessage } from './last-commit'
import { readGitDate } from './read-date'
import { runAction } from './run-action'
import {
    commitRequest,
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('commit options', () => {
    let repository: TestRepository
    let gitPath: string

    function run(request: CommitRequest): ReturnType<typeof runAction> {
        return runAction({ gitPath, repositoryPath: repository.path }, commitAction(request))
    }

    function withOptions(options: CommitOption[]): CommitRequest {
        return { ...commitRequest('Summary', ''), options }
    }

    function lastCommitField(format: string): string {
        return repository.git('log', '-1', `--format=${format}`).trim()
    }

    function stageFile(path: string): void {
        repository.writeFile(path, `${path}\n`)
        repository.git('add', '--', path)
    }

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    beforeEach(() => {
        repository = createTestRepository()
        stageFile('a.txt')
        repository.git('commit', '-qm', 'First\n\nFirst description.')
    })

    afterEach(() => {
        repository.remove()
    })

    it('amends with nothing staged and keeps the message', async () => {
        const record = await run({ ...commitRequest('', ''), amend: true, keepMessage: true })

        expect(record).toMatchObject({ exitCode: 0, typedCommand: 'git commit --amend --no-edit' })
        expect(lastCommitField('%B')).toBe('First\n\nFirst description.')
        expect(repository.git('rev-list', '--count', 'HEAD').trim()).toBe('1')
    })

    it('amends with a new message and the staged files', async () => {
        stageFile('b.txt')

        const record = await run({ ...commitRequest('Second', 'New text.'), amend: true })

        expect(record).toMatchObject({
            exitCode: 0,
            typedCommand: 'git commit --amend -m Second -m "New text."',
            ranCommand: 'git commit --amend -F -'
        })
        expect(lastCommitField('%B')).toBe('Second\n\nNew text.')
        expect(repository.git('show', '--format=', '--name-only', 'HEAD').trim().split('\n')).toEqual([
            'a.txt',
            'b.txt'
        ])
    })

    it('sets the author, author date and sign-off', async () => {
        stageFile('b.txt')

        const record = await run(
            withOptions([
                { name: '--author', value: 'Ana Ruiz <ana@example.com>' },
                { name: '--date', value: '2026-11-30T17:00:00+01:00' },
                { name: '--signoff' }
            ])
        )

        expect(record.exitCode).toBe(0)
        expect(record.typedCommand).toBe(
            'git commit --author="Ana Ruiz <ana@example.com>" --date=2026-11-30T17:00:00+01:00 --signoff -m Summary'
        )
        expect(lastCommitField('%an <%ae> %aI')).toBe('Ana Ruiz <ana@example.com> 2026-11-30T17:00:00+01:00')
        expect(lastCommitField('%B')).toContain('Signed-off-by: Test Committer <committer@example.com>')
    })

    it('sets the committer date through the environment', async () => {
        stageFile('b.txt')

        const record = await run(
            withOptions([{ name: 'GIT_COMMITTER_DATE', value: '2026-11-30T17:00:00+01:00' }])
        )

        expect(record.exitCode).toBe(0)
        expect(record.typedCommand).toBe('GIT_COMMITTER_DATE=2026-11-30T17:00:00+01:00 git commit -m Summary')
        expect(lastCommitField('%cI')).toBe('2026-11-30T17:00:00+01:00')
        // Unix time, because git versions differ in how %aI writes UTC (+00:00 or Z).
        expect(lastCommitField('%at')).toBe('1767225600')
    })

    it('commits nothing new with allow empty', async () => {
        const record = await run(
            withOptions([{ name: '--allow-empty' }, { name: '--trailer', value: 'Ref: 12' }])
        )

        expect(record.exitCode).toBe(0)
        expect(repository.git('rev-list', '--count', 'HEAD').trim()).toBe('2')
        expect(lastCommitField('%(trailers:key=Ref,valueonly)')).toBe('12')
    })
})

describe('commit request validation', () => {
    const plain = commitRequest('Summary', '')

    it('accepts the options the form offers', () => {
        const request = {
            ...plain,
            options: [
                { name: '--signoff' },
                { name: '--trailer', value: 'A: 1' },
                { name: '--trailer', value: 'B: 2' },
                { name: 'GIT_COMMITTER_DATE', value: '2026-11-30T17:00:00+01:00' }
            ]
        }
        expect(requireCommitRequest(request)).toEqual(request)
    })

    it.each([
        ['a refused flag', [{ name: '-e' }]],
        ['a flag that sets the message', [{ name: '--message', value: 'x' }]],
        ['a flag that takes paths', [{ name: '--all' }]],
        ['an unknown flag', [{ name: '--frobnicate' }]],
        ['a value on a switch', [{ name: '--signoff', value: 'x' }]],
        ['a missing value', [{ name: '--author' }]],
        ['a value with a line break', [{ name: '--author', value: 'A\nB' }]],
        ['a repeated option', [{ name: '--signoff' }, { name: '--signoff' }]],
        ['a committer date git would not read', [{ name: 'GIT_COMMITTER_DATE', value: 'yesterday' }]]
    ])('refuses %s', (_case, options) => {
        expect(() => requireCommitRequest({ ...plain, options })).toThrow(TypeError)
    })
})

describe('last commit', () => {
    let repository: TestRepository
    let gitPath: string

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    beforeEach(() => {
        repository = createTestRepository()
        repository.git('commit', '-q', '--allow-empty', '-m', 'Summary\n\nLine one.\nLine two.')
    })

    afterEach(() => {
        repository.remove()
    })

    it('reads the message and that no remote has it', async () => {
        expect(await readLastCommit({ gitPath, repositoryPath: repository.path })).toEqual({
            shortHash: repository.git('rev-parse', '--short', 'HEAD').trim(),
            summary: 'Summary',
            description: 'Line one.\nLine two.',
            pushedTo: null
        })
    })

    it('names the remote that has the commit', async () => {
        const remote = createBareRemote()
        try {
            repository.git('remote', 'add', 'team/origin', remote.path)
            repository.git('push', '-q', 'team/origin', 'main')

            expect((await readLastCommit({ gitPath, repositoryPath: repository.path })).pushedTo).toBe(
                'team/origin'
            )
        } finally {
            remote.remove()
        }
    })

    it('splits a message without a description', () => {
        expect(splitCommitMessage('Summary\n')).toEqual({ summary: 'Summary', description: '' })
    })
})

describe('git dates', () => {
    let repository: TestRepository
    let gitPath: string

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
        repository = createTestRepository()
    })

    afterAll(() => {
        repository.remove()
    })

    it.each([
        ['an ISO date', '2026-11-30T17:00:00+01:00', 1796054400],
        ['an RFC 2822 date', 'Sun, 30 Nov 2026 17:00:00 +0100', 1796054400]
    ])('reads %s', async (_case, text, seconds) => {
        expect(await readGitDate({ gitPath, repositoryPath: repository.path }, text)).toBe(seconds)
    })

    it.each(['not a date', 'now', 'never'])('returns null for %s', async (text) => {
        expect(await readGitDate({ gitPath, repositoryPath: repository.path }, text)).toBeNull()
    })

    it('shows the environment before the command', () => {
        expect(formatCommand(['commit'], { GIT_COMMITTER_DATE: 'a b' })).toBe(
            'GIT_COMMITTER_DATE="a b" git commit'
        )
    })
})
