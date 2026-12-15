import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { ReflogMove, ReflogSource } from '../../shared/reflog-types'
import { readReflogMoves } from './reflog'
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
            ['rebase (abort): returning to refs/heads/main', 'main'],
            ['commit: Work during the rebase', null],
            ['commit: Add login', 'main']
        ])
        expect(await lostSubjects()).toEqual(['Work during the rebase'])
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
        for (const move of moves) expect(gitNames).toContain(`${move.selector} ${move.message}`)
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
