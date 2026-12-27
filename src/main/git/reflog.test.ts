import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { ReflogMove, ReflogSource } from '../../shared/reflog-types'
import { deleteReflogEntries, readReflogMoves } from './reflog'
import { branchNamesOfHeadEntries, endsInsideRebase, groupedByRebase } from './reflog-moves'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('readReflogMoves', () => {
    let repository: TestRepository
    let day: number

    // Each commit is authored on its own day, since a commit with the same author and date as another counts as its copy.
    function commitFile(path: string, message: string): string {
        process.env['GIT_AUTHOR_DATE'] = `2026-01-${String(++day).padStart(2, '0')}T00:00:00Z`
        repository.writeFile(path, `${message}\n`)
        repository.git('add', '--', path)
        repository.git('commit', '-qm', message)
        return repository.git('rev-parse', 'HEAD').trim()
    }

    async function movesOf(source: ReflogSource = { kind: 'head' }): Promise<ReflogMove[]> {
        const location = { gitPath: testGitPath(), repositoryPath: repository.path }
        return (await readReflogMoves(location, source, null)).moves
    }

    async function lostSubjects(): Promise<string[]> {
        const lost = (await movesOf()).filter((move) => move.isLost)
        return [...new Set(lost.map((move) => move.commit.subject))]
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(() => {
        day = 0
        repository = createTestRepository()
        commitFile('readme.txt', 'Add readme')
    })

    afterEach(() => {
        isolateGitEnvironment()
        repository.remove()
    })

    it('lists the moves of HEAD, newest first, with no commit lost', async () => {
        commitFile('login.txt', 'Add login')

        expect((await movesOf()).map((move) => [move.message, move.branchName, move.isLost])).toEqual([
            ['commit: Add login', 'main', false],
            ['commit (initial): Add readme', 'main', false]
        ])
    })

    it('counts the commits a reset took off, and marks them lost', async () => {
        commitFile('login.txt', 'Add login')
        commitFile('fix.txt', 'Fix login')
        repository.git('reset', '-q', '--hard', 'HEAD~2')

        const [reset, fix, login, readme] = await movesOf()
        expect(reset).toMatchObject({
            message: 'reset: moving to HEAD~2',
            reset: { removed: 2, added: 0 },
            isLost: false
        })
        expect([fix.isLost, login.isLost, readme.isLost]).toEqual([true, true, false])
    })

    it('counts the commits a reset put back on', async () => {
        const login = commitFile('login.txt', 'Add login')
        repository.git('reset', '-q', '--hard', 'HEAD~1')
        repository.git('reset', '-q', '--hard', login)

        expect((await movesOf())[0].reset).toEqual({ removed: 0, added: 1 })
        expect(await lostSubjects()).toEqual([])
    })

    it('does not count a commit as lost when an amend replaced it', async () => {
        commitFile('login.txt', 'Add login')
        repository.git('commit', '-q', '--amend', '-m', 'Add the login form')

        expect(await lostSubjects()).toEqual([])
    })

    it('shows a rebase as one move, without counting the replayed commits as lost', async () => {
        repository.git('switch', '-qc', 'feature')
        commitFile('login.txt', 'Add login')
        commitFile('fix.txt', 'Fix login')
        repository.git('switch', '-q', 'main')
        commitFile('main.txt', 'Update main')
        repository.git('switch', '-q', 'feature')
        repository.git('rebase', '-q', 'main')

        const moves = await movesOf()
        expect(moves.slice(0, 2).map((move) => [move.message, move.branchName])).toEqual([
            ['rebase (finish): returning to refs/heads/feature', 'feature'],
            ['checkout: moving from main to feature', 'feature']
        ])
        expect(moves.filter((move) => move.message.startsWith('rebase'))).toHaveLength(1)
        expect(await lostSubjects()).toEqual([])
    })

    it('keeps a commit made while a rebase was paused, after the rebase is aborted', async () => {
        commitFile('login.txt', 'Add login')
        // The failing command pauses the rebase.
        expect(() => repository.git('rebase', '--force-rebase', '--exec', 'false', 'HEAD~1')).toThrow()
        commitFile('during.txt', 'Work during the rebase')
        repository.git('rebase', '--abort')

        expect((await movesOf()).slice(0, 3).map((move) => [move.message, move.branchName])).toEqual([
            // Git 2.38's message has no branch.
            [
                expect.stringMatching(/^rebase \(abort\): (returning to refs\/heads\/main|updating HEAD)$/),
                'main'
            ],
            ['commit: Work during the rebase', null],
            ['commit: Add login', 'main']
        ])
        expect(await lostSubjects()).toEqual(['Work during the rebase'])
    })

    it('groups an abort as git 2.38 writes it, and names the branch', () => {
        const entries = [
            'rebase (abort): updating HEAD',
            'commit: Work during the rebase',
            'rebase (pick): Add login',
            'rebase (start): checkout HEAD~1',
            'commit: Add login'
        ].map((message) => ({ message }))

        const messages = groupedByRebase(entries).map((group) => group.map((entry) => entry.message))

        expect(messages).toEqual([
            [entries[0].message, entries[2].message, entries[3].message],
            [entries[1].message],
            [entries[4].message]
        ])
        expect(branchNamesOfHeadEntries(entries, 'main')).toEqual(['main', null, null, 'main', 'main'])
        expect(endsInsideRebase(entries.slice(0, 3))).toBe(true)
    })

    it('marks the commits of a deleted branch lost', async () => {
        repository.git('switch', '-qc', 'experiment')
        commitFile('try.txt', 'Try something')
        repository.git('switch', '-q', 'main')
        repository.git('branch', '-qD', 'experiment')

        expect(await lostSubjects()).toEqual(['Try something'])
    })

    it('does not count a commit as lost while a tag or a remote branch has it', async () => {
        const tagged = commitFile('login.txt', 'Add login')
        const fetched = commitFile('fix.txt', 'Fix login')
        repository.git('tag', 'v1', tagged)
        repository.git('update-ref', 'refs/remotes/origin/main', fetched)
        repository.git('reset', '-q', '--hard', 'HEAD~2')

        expect(await lostSubjects()).toEqual([])
    })

    it('counts a commit that only a stash builds on as lost', async () => {
        commitFile('login.txt', 'Add login')
        repository.writeFile('login.txt', 'half done\n')
        repository.git('stash', 'push', '-q')
        repository.git('reset', '-q', '--hard', 'HEAD~1')

        expect(await lostSubjects()).toContain('Add login')
    })

    it('does not count the commit a detached HEAD is on, until HEAD leaves it', async () => {
        repository.git('switch', '-q', '--detach')
        commitFile('try.txt', 'Try something')
        expect(await lostSubjects()).toEqual([])

        repository.git('switch', '-q', 'main')
        expect(await lostSubjects()).toEqual(['Try something'])
    })

    it('names the branch each move was on, across switches and a rename', async () => {
        repository.git('switch', '-qc', 'feature/login')
        commitFile('login.txt', 'Add login')
        repository.git('switch', '-q', 'main')
        commitFile('main.txt', 'Update main')

        expect((await movesOf()).map((move) => move.branchName)).toEqual([
            'main',
            'main',
            'feature/login',
            'feature/login',
            'main'
        ])
    })

    it('reads a move git recorded without a message', async () => {
        const login = commitFile('login.txt', 'Add login')
        repository.git('switch', '-q', '--detach')
        repository.git('update-ref', '--no-deref', 'HEAD', `${login}~1`)

        expect((await movesOf())[0].message).toBe('')
    })

    it("reads a remote branch's reflog, where a commit a force push replaced is lost", async () => {
        const fetched = commitFile('pay.txt', 'Fix payments')
        repository.git('reset', '-q', '--hard', 'HEAD~1')
        repository.git(
            'update-ref',
            '--create-reflog',
            '-m',
            'fetch: fast-forward',
            'refs/remotes/origin/main',
            fetched
        )
        repository.git('update-ref', '-m', 'fetch: forced-update', 'refs/remotes/origin/main', 'HEAD')
        // A local branch with the remote branch's name, which the reflog must not be read from.
        repository.git('branch', 'origin/main')

        const moves = await movesOf({ kind: 'remote', name: 'origin/main' })
        expect(moves.map((move) => [move.message, move.branchName, move.isLost])).toEqual([
            ['fetch: forced-update', 'origin/main', false],
            ['fetch: fast-forward', 'origin/main', true]
        ])
    })

    it('reads only the newest entries up to a limit, and says whether there are older ones', async () => {
        commitFile('login.txt', 'Add login')
        repository.git('reset', '-q', '--hard', 'HEAD~1')
        const location = { gitPath: testGitPath(), repositoryPath: repository.path }

        const newest = await readReflogMoves(location, { kind: 'head' }, 1)
        expect(newest.moves.map((move) => [move.message, move.reset])).toEqual([
            ['reset: moving to HEAD~1', { removed: 1, added: 0 }]
        ])
        expect(newest.hasMore).toBe(true)
        expect((await readReflogMoves(location, { kind: 'head' }, 3)).hasMore).toBe(false)
    })

    it('names each move as git does, counting the entries a rebase hides', async () => {
        repository.git('switch', '-q', '-c', 'feature')
        commitFile('one.txt', 'One')
        commitFile('two.txt', 'Two')
        repository.git('switch', '-q', 'main')
        commitFile('other.txt', 'Other')
        repository.git('switch', '-q', 'feature')
        repository.git('rebase', '-q', 'main')
        const gitNames = repository.git('log', '-g', '--format=%gd %gs', 'HEAD').trim().split('\n')

        const moves = await movesOf()

        expect(moves.length).toBeLessThan(gitNames.length)
        for (const move of moves)
            expect(gitNames).toContain(`HEAD@{${move.entries[0].position}} ${move.message}`)
    })

    it('reads past the limit to the start of a rebase, so the rebase is one move', async () => {
        repository.git('switch', '-q', '-c', 'feature')
        commitFile('one.txt', 'One')
        commitFile('two.txt', 'Two')
        repository.git('switch', '-q', 'main')
        commitFile('other.txt', 'Other')
        repository.git('switch', '-q', 'feature')
        repository.git('rebase', '-q', 'main')
        const location = { gitPath: testGitPath(), repositoryPath: repository.path }
        const [wholeRebase] = await movesOf()

        const [firstMove] = (await readReflogMoves(location, { kind: 'head' }, 2)).moves

        expect(wholeRebase.entries.length).toBeGreaterThan(2)
        expect(firstMove.entries).toEqual(wholeRebase.entries)
    })

    describe('deleteReflogEntries', () => {
        const location = (): { gitPath: string; repositoryPath: string } => ({
            gitPath: testGitPath(),
            repositoryPath: repository.path
        })
        const gitMessages = (ref: string): string[] =>
            repository.git('log', '-g', '--format=%gs', ref, '--').trim().split('\n')

        it('deletes the entries of a move from the reflog it was read from', async () => {
            commitFile('login.txt', 'Add login')
            commitFile('search.txt', 'Add search')
            const source = { kind: 'branch', name: 'main' } as const
            const move = (await movesOf(source)).find(({ message }) => message === 'commit: Add login')!

            const record = await deleteReflogEntries(location(), source, move.entries)

            expect(record.exitCode).toBe(0)
            expect(record.typedCommand).toBe('git reflog delete "main@{1}"')
            expect(gitMessages('refs/heads/main')).not.toContain('commit: Add login')
            expect(gitMessages('HEAD')).toContain('commit: Add login')
        })

        it('deletes all of a rebase and leaves what was committed while the rebase was paused', async () => {
            commitFile('login.txt', 'Add login')
            repository.git('switch', '-q', '-c', 'feature', 'HEAD~1')
            commitFile('login.txt', 'Another login')
            expect(() => repository.git('rebase', 'main')).toThrow()
            repository.writeFile('login.txt', 'resolved\n')
            repository.git('add', '.')
            repository.git('commit', '-q', '-m', 'Work during the rebase')
            repository.git('rebase', '--abort')
            commitFile('later.txt', 'Later')
            const abort = (await movesOf()).find(({ message }) => message.startsWith('rebase (abort)'))!
            expect(abort.entries.length).toBeGreaterThan(1)

            await deleteReflogEntries(location(), { kind: 'head' }, abort.entries)

            const left = gitMessages('HEAD')
            expect(left.filter((message) => message.startsWith('rebase'))).toEqual([])
            expect(left).toContain('commit: Work during the rebase')
        })

        it('still counts a reset from the commit git recorded, after the entry before the reset is deleted', async () => {
            commitFile('login.txt', 'Add login')
            repository.git('reset', '-q', '--hard', 'HEAD~1')
            const beforeReset = (await movesOf())[1]

            await deleteReflogEntries(location(), { kind: 'head' }, beforeReset.entries)

            expect((await movesOf())[0].reset).toEqual({ removed: 1, added: 0 })
        })

        it("refuses to delete a reflog's newest entry", async () => {
            const [newest] = await movesOf()

            await expect(deleteReflogEntries(location(), { kind: 'head' }, newest.entries)).rejects.toThrow(
                "The newest entry can't be deleted"
            )
        })

        it('deletes nothing when an entry is named twice', async () => {
            commitFile('login.txt', 'Add login')
            commitFile('search.txt', 'Add search')
            const move = (await movesOf()).find(({ message }) => message === 'commit: Add login')!
            const before = gitMessages('HEAD')

            await expect(
                deleteReflogEntries(location(), { kind: 'head' }, [...move.entries, ...move.entries])
            ).rejects.toThrow('can only be named once')
            expect(gitMessages('HEAD')).toEqual(before)
        })

        it('deletes nothing when the reflog changed after it was read', async () => {
            commitFile('login.txt', 'Add login')
            commitFile('search.txt', 'Add search')
            const move = (await movesOf()).find(({ message }) => message === 'commit: Add login')!
            commitFile('later.txt', 'Later')
            const before = gitMessages('HEAD')

            await expect(deleteReflogEntries(location(), { kind: 'head' }, move.entries)).rejects.toThrow(
                'The reflog changed'
            )
            expect(gitMessages('HEAD')).toEqual(before)
        })
    })

    it("reads one branch's reflog", async () => {
        repository.git('switch', '-qc', 'feature')
        commitFile('login.txt', 'Add login')
        repository.git('switch', '-q', 'main')
        commitFile('main.txt', 'Update main')

        expect(
            (await movesOf({ kind: 'branch', name: 'feature' })).map((move) => [
                move.message,
                move.branchName
            ])
        ).toEqual([
            ['commit: Add login', 'feature'],
            ['branch: Created from HEAD', 'feature']
        ])
    })
})
