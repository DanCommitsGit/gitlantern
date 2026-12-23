import { beforeEach, describe, expect, it } from 'vitest'
import { readReflogMoves } from './reflog'
import { readRebasePreview, runRebaseList } from './run-rebase-list'
import {
    createRebaseTestRepository,
    tenLines,
    type RebaseTestRepository,
    type TestLine
} from './test-rebase-repository'
import { setUpRebaseList } from './test-run-rebase-list'

describe.each(['installed', 'included'])('running a rebase list with the %s git', (source) => {
    let repository: RebaseTestRepository
    const { inRepository, run, runClean, runWithGit, files, message } = setUpRebaseList(
        source,
        () => repository,
        (created) => (repository = created)
    )

    function threeCommits(): void {
        for (const name of ['A', 'B', 'C']) repository.commitFile(name, `${name}\n`)
    }

    describe('on a straight line', () => {
        beforeEach(threeCommits)

        it('rewords, keeping the commits below as they are', async () => {
            const hashOfA = repository.hashOf('HEAD~2')

            const result = await runClean([
                ['pick', 'A'],
                ['reword', 'B', '# B\n\n# more'],
                ['pick', 'C']
            ])

            expect(repository.hashOf('HEAD~2')).toBe(hashOfA)
            expect(message('HEAD~1')).toBe('# B\n\n# more')
            expect(Object.keys(result.newHashes!)).toHaveLength(2)
        })

        it('drops', async () => {
            await runClean([
                ['pick', 'A'],
                ['drop', 'B'],
                ['pick', 'C']
            ])

            expect(repository.subjects()).toEqual(['C', 'A', 'First'])
        })

        it('squashes into one commit with both messages', async () => {
            const oldHashes = [repository.hashOfSubject('A'), repository.hashOfSubject('B')]
            const result = await runClean([
                ['pick', 'A'],
                ['squash', 'B'],
                ['pick', 'C']
            ])

            expect(message('HEAD~1')).toBe('A\n\nB')
            expect(files('HEAD~1')).toContain('B')
            expect(oldHashes.map((oldHash) => result.newHashes![oldHash])).toEqual(
                Array(2).fill(repository.hashOf('HEAD~1'))
            )
        })

        it('fixes up, keeping the message', async () => {
            await runClean([
                ['pick', 'A'],
                ['fixup', 'C'],
                ['pick', 'B']
            ])

            expect(repository.subjects()).toEqual(['B', 'A', 'First'])
            expect(files('HEAD~1')).toContain('C')
        })

        it('reorders, and calls the move a rebase in the reflog', async () => {
            await runClean([
                ['pick', 'C'],
                ['pick', 'A'],
                ['pick', 'B']
            ])

            expect(repository.subjects()).toEqual(['B', 'A', 'C', 'First'])
            expect(repository.git('reflog', '-1', '--format=%gs', 'HEAD')).toMatch(
                /^rebase \(finish\): refs\/heads\/main onto [0-9a-f]+\n$/
            )
        })

        it('refuses a list with nothing changed, and one for a branch that moved', async () => {
            const unchanged: TestLine[] = [
                ['pick', 'A'],
                ['pick', 'B'],
                ['pick', 'C']
            ]
            await expect(run(unchanged)).rejects.toThrow('Nothing in the list changed')

            const request = repository.request([['drop', 'C']])
            repository.commitFile('D', 'D\n')
            await expect(runRebaseList(inRepository(), request)).rejects.toThrow(
                'The current branch moved. Press Cancel, then start the interactive rebase again.'
            )
        })

        it('leaves everything when the commit-msg hook refuses', async () => {
            repository.writeExecutable('.git/hooks/commit-msg', '#!/bin/sh\necho no\nexit 1\n')
            const headHash = repository.hashOf('HEAD')

            const result = await run([['reword', 'C', 'New']])

            expect(result).toMatchObject({ newHashes: null, record: { exitCode: 1 } })
            expect(repository.hashOf('HEAD')).toBe(headHash)
        })

        it('signs nothing when git is not set to sign', async () => {
            await runClean([['reword', 'C', 'New']])

            expect(repository.git('cat-file', 'commit', 'HEAD')).not.toContain('gpgsig')
        })

        it('moves other branches that point into the list', async () => {
            repository.git('branch', 'at-a', 'HEAD~2')
            repository.git('branch', 'at-b', 'HEAD~1')

            await runClean(
                [
                    ['pick', 'A'],
                    ['drop', 'B'],
                    ['reword', 'C', 'New']
                ],
                true
            )

            expect(repository.subjects('at-a')).toEqual(['A', 'First'])
            expect(repository.subjects('at-b')).toEqual(['B', 'A', 'First'])
        })

        it('previews that a list git runs stashes uncommitted changes', async () => {
            repository.writeFile('A', 'staged\n')
            repository.git('add', 'A')

            const preview = await readRebasePreview(
                inRepository(),
                repository.request([
                    ['edit', 'C'],
                    ['pick', 'B']
                ])
            )

            expect(preview).toEqual({ conflict: null, willStash: true })
        })

        it('deletes the messages of an earlier rebase', async () => {
            repository.writeFile('.git/gitlantern-rebase/old/todo', 'pick\n')

            await runWithGit([['edit', 'C']])

            expect(repository.rebaseFolders()).toHaveLength(1)
            expect(repository.rebaseFolders()).not.toContain('old')
        })

        it('gives git rebase the whole list, with new messages', async () => {
            repository.git('branch', 'at-b', 'HEAD~1')

            const result = await runWithGit(
                [
                    ['reword', 'B', '# B'],
                    ['squash', 'A'],
                    ['edit', 'C']
                ],
                true
            )
            expect(result).toMatchObject({ isStopped: true, isAtEdit: true })
            repository.git('rebase', '--continue')

            expect(repository.subjects()).toEqual(['C', '# B', 'First'])
            expect(message('HEAD~1')).toBe('# B')
            expect(files('HEAD~1')).toContain('A')
            expect(repository.subjects('at-b')).toEqual(['# B', 'First'])
        })
    })

    it('gives git the list and the messages in a folder with spaces, quotes and accents', async () => {
        repository.remove()
        repository = createRebaseTestRepository("gitlantern test é ' $x-")
        repository.commitFile('notes.txt', tenLines(), 'First')
        repository.commitFile('A', 'A\n')

        await runWithGit([
            ['reword', 'First', 'New first é'],
            ['edit', 'A']
        ])
        repository.git('rebase', '--continue')

        expect(repository.subjects()).toEqual(['A', 'New first é'])
    })

    // Older moves keep their branch names only while the finish entry reads as a whole rebase.
    it.each(['HEAD', 'main'])(
        'shows as one rebase in the reflog of %s, after an older rebase',
        async (ref) => {
            repository.commitFile('A', 'A\n')
            repository.git('rebase', '-q', '--signoff', 'HEAD~1')
            repository.commitFile('B', 'B\n')
            await runClean([
                ['pick', 'B'],
                ['pick', 'A']
            ])

            const source = ref === 'HEAD' ? { kind: 'head' as const } : { kind: 'branch' as const, name: ref }
            const { moves } = await readReflogMoves(inRepository(), source, null)

            expect(moves[0].message).toMatch(/^rebase \(finish\): /)
            expect(moves[0].branchName).toBe('main')
            expect(moves.slice(1).every((move) => move.branchName === 'main')).toBe(true)
            expect(moves.filter((move) => move.message.startsWith('rebase'))).toHaveLength(2)
            expect(moves.some((move) => move.isLost)).toBe(false)
        }
    )

    it('rewrites the first commit', async () => {
        repository.commitFile('A', 'A\n')

        await runClean([
            ['pick', 'A'],
            ['reword', 'First', 'New first']
        ])

        expect(repository.subjects()).toEqual(['New first', 'A'])
    })
})
