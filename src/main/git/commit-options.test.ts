import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { CommitOption, CommitRequest } from '../../shared/commit-options'
import { commitAction, formatCommand } from '../../shared/git-actions'
import { requireCommitRequest } from '../ipc-validation'
import { rankPeople, readAuthors, type PeopleCommit } from './authors'
import { readLastCommit } from './last-commit'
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

    it('makes a fixup commit, ignoring the summary and description', async () => {
        const commitHash = lastCommitField('%H')
        stageFile('b.txt')

        const record = await run({
            ...commitRequest('Typed', 'Typed body'),
            fixup: { kind: 'fixup', commitHash }
        })

        expect(record).toMatchObject({
            exitCode: 0,
            typedCommand: `git commit --fixup=${commitHash.slice(0, 7)} --no-edit`
        })
        expect(lastCommitField('%B')).toBe('fixup! First')
    })

    it('makes a squash commit with the description under the summary git writes', async () => {
        const commitHash = lastCommitField('%H')
        stageFile('b.txt')

        const record = await run({
            ...commitRequest('Typed', 'Why\n'),
            fixup: { kind: 'squash', commitHash }
        })

        expect(record.exitCode).toBe(0)
        expect(lastCommitField('%B')).toBe('squash! First\n\nWhy')
    })

    it('makes a squash commit without a description', async () => {
        const commitHash = lastCommitField('%H')
        stageFile('b.txt')

        const record = await run({ ...commitRequest('', ''), fixup: { kind: 'squash', commitHash } })

        expect(record.exitCode).toBe(0)
        expect(lastCommitField('%B')).toBe('squash! First')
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

    it('adds a co-author as a trailer', async () => {
        stageFile('b.txt')

        const record = await run(
            withOptions([{ name: 'Co-authored-by', value: 'Priya Shah <priya@example.com>' }])
        )

        expect(record.typedCommand).toBe(
            'git commit --trailer="Co-authored-by: Priya Shah <priya@example.com>" -m Summary'
        )
        expect(lastCommitField('%(trailers:key=Co-authored-by,valueonly)')).toBe(
            'Priya Shah <priya@example.com>'
        )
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

describe('authors', () => {
    let repository: TestRepository
    let gitPath: string

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    beforeEach(() => {
        repository = createTestRepository()
    })

    afterEach(() => {
        repository.remove()
    })

    function commitAs(author: string, ...trailers: string[]): void {
        repository.git(
            'commit',
            '-q',
            '--allow-empty',
            '-m',
            'Change',
            `--author=${author}`,
            // The test environment pins commit dates to early 2026. Use "now" so a shared commit still has its full 30x weight.
            '--date=now',
            ...trailers.map((trailer) => `--trailer=${trailer}`)
        )
    }

    const you = { name: 'You', email: 'you@example.com' }

    it('is empty before the first commit', async () => {
        expect(await readAuthors({ gitPath, repositoryPath: repository.path }, you)).toEqual([])
    })

    it('ranks people on commits you share first, counts co-authors, and leaves out you and merge commits', async () => {
        const mainBranch = repository.git('symbolic-ref', '--short', 'HEAD').trim()
        commitAs('Ana Ruiz <ana@example.com>')
        commitAs('Ana Ruiz <ana@example.com>')
        commitAs('Daniel Ng <dan@example.com>', 'Co-authored-by: Priya Shah <priya@example.com>')
        commitAs('Daniel Ng <dan@example.com>', 'Co-authored-by: You <YOU@example.com>')
        repository.git('checkout', '-q', '-b', 'side')
        commitAs('Ana Ruiz <ana@example.com>')
        repository.git('checkout', '-q', mainBranch)
        repository.git(
            '-c',
            'user.name=Merger',
            '-c',
            'user.email=merger@example.com',
            'merge',
            '-q',
            '--no-ff',
            '-m',
            'Merge side',
            'side'
        )

        expect(await readAuthors({ gitPath, repositoryPath: repository.path }, you)).toEqual([
            'Daniel Ng <dan@example.com>',
            'Ana Ruiz <ana@example.com>',
            'Priya Shah <priya@example.com>'
        ])
    })
})

describe('rankPeople', () => {
    const now = Date.UTC(2026, 11, 1)
    const you = { name: 'You', email: 'you@example.com' }
    const noIdentity = { name: null, email: null }
    const daysAgo = (days: number): number => now - days * 24 * 60 * 60 * 1000
    const commitsBy = (
        author: string,
        count: number,
        age: number,
        coAuthors: string[] = []
    ): PeopleCommit[] => Array.from({ length: count }, () => ({ time: daysAgo(age), author, coAuthors }))

    it('counts a commit from 90 days ago half as much as one from today', () => {
        const old = commitsBy('Old <old@example.com>', 3, 90)
        const recent = commitsBy('New <new@example.com>', 1, 0)

        expect(rankPeople([...old, ...recent], noIdentity, now)).toEqual([
            'Old <old@example.com>',
            'New <new@example.com>'
        ])
        expect(rankPeople([...old.slice(2), ...recent], noIdentity, now)).toEqual([
            'New <new@example.com>',
            'Old <old@example.com>'
        ])
    })

    it('counts a commit shared with you today 30 times', () => {
        const shared = commitsBy('You <you@example.com>', 1, 0, ['Sam <sam@example.com>'])

        expect(rankPeople([...shared, ...commitsBy('Ana <ana@example.com>', 29, 0)], you, now)[0]).toBe(
            'Sam <sam@example.com>'
        )
        expect(rankPeople([...shared, ...commitsBy('Ana <ana@example.com>', 31, 0)], you, now)[0]).toBe(
            'Ana <ana@example.com>'
        )
    })

    it('lets the extra weight of a shared commit fade within a few months', () => {
        // At 90 days the shared commit scores about 0.67, and the two ordinary commits 1.
        const shared = commitsBy('Sam <sam@example.com>', 1, 90, ['You <you@example.com>'])

        expect(rankPeople([...shared, ...commitsBy('Ana <ana@example.com>', 2, 90)], you, now)[0]).toBe(
            'Ana <ana@example.com>'
        )
    })

    it('scores a bot by its newest commit only', () => {
        const bot = 'dependabot[bot] <support@github.com>'

        expect(
            rankPeople([...commitsBy(bot, 10, 0), ...commitsBy('Ana <ana@example.com>', 2, 0)], you, now)
        ).toEqual(['Ana <ana@example.com>', bot])
        expect(
            rankPeople([...commitsBy(bot, 1, 0), ...commitsBy('Ana <ana@example.com>', 1, 180)], you, now)
        ).toEqual([bot, 'Ana <ana@example.com>'])
        expect(
            rankPeople(
                [
                    ...commitsBy('You <you@example.com>', 1, 0, [bot]),
                    ...commitsBy('Ana <ana@example.com>', 2, 0)
                ],
                you,
                now
            )
        ).toEqual(['Ana <ana@example.com>', bot])
    })

    it('keeps the first name seen for an email, ignoring case', () => {
        const commits = [
            ...commitsBy('Ana Ruiz <ana@example.com>', 1, 0),
            ...commitsBy('ana <ANA@example.com>', 1, 5)
        ]

        expect(rankPeople(commits, noIdentity, now)).toEqual(['Ana Ruiz <ana@example.com>'])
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
                { name: 'Co-authored-by', value: 'Ana Ruiz <ana@example.com>' },
                { name: 'Co-authored-by', value: 'Daniel Ng <dan@example.com>' },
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

    it('accepts a fixup and refuses an unknown kind or a short hash', () => {
        const fixup = { kind: 'squash', commitHash: 'a'.repeat(40) }

        expect(requireCommitRequest({ ...plain, fixup })).toEqual({ ...plain, fixup })
        expect(() => requireCommitRequest({ ...plain, fixup: { ...fixup, kind: 'amend' } })).toThrow(
            TypeError
        )
        expect(() => requireCommitRequest({ ...plain, fixup: { ...fixup, commitHash: 'abc1234' } })).toThrow(
            TypeError
        )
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
