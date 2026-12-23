import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { RebaseResult } from '../../shared/rebase-list'
import { includedGit } from './included-git'
import { readReflogMoves } from './reflog'
import { readRebasePreview, runRebaseList } from './run-rebase-list'
import type { Git, GitRepository } from './run-git'
import {
    createRebaseTestRepository,
    tenLines,
    type RebaseTestRepository,
    type TestLine
} from './test-rebase-repository'
import { isolateGitEnvironment, testGitPath } from './test-repository'

describe.each(['installed', 'included'])('running a rebase list with the %s git', (source) => {
    let repository: RebaseTestRepository
    let listGit: Git

    function inRepository(): GitRepository {
        return { ...listGit, repositoryPath: repository.path }
    }

    function run(lines: TestLine[], movesOtherBranches = false): Promise<RebaseResult> {
        return runRebaseList(inRepository(), repository.request(lines, movesOtherBranches))
    }

    // Made the new commits directly, without git's rebase.
    async function runClean(lines: TestLine[], movesOtherBranches = false): Promise<RebaseResult> {
        const result = await run(lines, movesOtherBranches)
        expect(result).toMatchObject({ isStopped: false, record: { exitCode: 0 } })
        expect(result.record.exactCommand).toContain('update-ref')
        expect(repository.git('status', '--porcelain')).toBe('')
        return result
    }

    async function runWithGit(lines: TestLine[], movesOtherBranches = false): Promise<RebaseResult> {
        const result = await run(lines, movesOtherBranches)
        expect(result.record.exactCommand).toContain(' rebase ')
        return result
    }

    function files(revision = 'HEAD'): string[] {
        return repository.git('ls-tree', '-r', '--name-only', revision).split('\n').filter(Boolean)
    }

    function message(revision = 'HEAD'): string {
        return repository.git('log', '-1', '--format=%B', revision).trimEnd()
    }

    function parentSubjects(revision: string): string[] {
        return repository.git('log', '-1', '--format=%P', revision).trim().split(' ').map(message)
    }

    beforeAll(async () => {
        isolateGitEnvironment()
        listGit = source === 'included' ? await includedGit(testGitPath()) : { gitPath: testGitPath() }
    })

    beforeEach(() => {
        repository = createRebaseTestRepository()
        repository.commitFile('notes.txt', tenLines(), 'First')
    })

    afterEach(() => {
        repository.remove()
    })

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

    // X and Y change the same line one after the other, so swapping them conflicts.
    it('previews a conflict, and stops at it', async () => {
        repository.commitFile('notes.txt', tenLines({ 5: 'x' }), 'X')
        repository.commitFile('notes.txt', tenLines({ 5: 'y' }), 'Y')
        const lines: TestLine[] = [
            ['pick', 'Y'],
            ['pick', 'X']
        ]

        expect(await readRebasePreview(inRepository(), repository.request(lines))).toEqual({
            conflict: { commitHash: repository.hashOfSubject('Y'), paths: ['notes.txt'] },
            willStash: false
        })
        expect(await runWithGit(lines)).toMatchObject({
            isStopped: true,
            hasConflicts: true,
            isAtEdit: false
        })
    })

    it('does not call a conflict at a commit set to Edit a stop to edit', async () => {
        repository.commitFile('notes.txt', tenLines({ 5: 'x' }), 'X')
        repository.commitFile('notes.txt', tenLines({ 5: 'y' }), 'Y')

        const result = await runWithGit([
            ['edit', 'Y'],
            ['pick', 'X']
        ])

        expect(result).toMatchObject({ isStopped: true, hasConflicts: true, isAtEdit: false })
    })

    it('does not call a refused new message a stop to edit', async () => {
        repository.commitFile('A', 'A\n')
        repository.commitFile('B', 'B\n')
        repository.writeExecutable('.git/hooks/commit-msg', '#!/bin/sh\necho no\nexit 1\n')

        const result = await runWithGit([
            ['reword', 'A', 'New'],
            ['edit', 'B']
        ])

        expect(result).toMatchObject({ isStopped: true, hasConflicts: false, isAtEdit: false })
    })

    // A, then a side branch from A merged by "Merge", then B.
    function withMerge(): void {
        repository.commitFile('A', 'A\n')
        repository.git('switch', '-q', '-c', 'side')
        repository.commitFile('S', 'S\n')
        repository.git('switch', '-q', 'main')
        repository.commitFile('M', 'M\n')
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge', 'side')
        repository.commitFile('B', 'B\n')
    }

    it('edits commits on both sides of a merge', async () => {
        withMerge()

        await runClean([
            ['reword', 'A', 'New A'],
            ['pick', 'M'],
            ['merge', 'Merge'],
            ['reword', 'B', 'New B']
        ])

        expect(parentSubjects('HEAD~1')).toEqual(['M', 'S'])
        expect(parentSubjects('HEAD^^2')).toEqual(['New A'])
        expect(repository.subjects()).toContain('New B')
        expect(files()).toEqual(['A', 'B', 'M', 'S', 'notes.txt'])
    })

    it('keeps a hand-resolved merge when nothing conflicts', async () => {
        repository.commitFile('other.txt', tenLines(), 'Other')
        repository.git('switch', '-q', '-c', 'side')
        repository.commitFile('notes.txt', tenLines({ 5: 'side' }), 'Side')
        repository.git('switch', '-q', 'main')
        repository.commitFile('notes.txt', tenLines({ 5: 'main' }), 'Main')
        expect(() => repository.git('merge', '-q', 'side')).toThrow()
        repository.writeFile('notes.txt', tenLines({ 5: 'by hand' }))
        repository.git('commit', '-qam', 'Merge')

        await runClean([
            ['reword', 'Other', 'New other'],
            ['pick', 'Main'],
            ['merge', 'Merge']
        ])

        expect(repository.read('notes.txt')).toBe(tenLines({ 5: 'by hand' }))
    })

    // The side branch forks from X, in the middle of the rows before the merge.
    function forkedFromX(): void {
        for (const name of ['A', 'B', 'X']) repository.commitFile(name, `${name}\n`)
        repository.git('switch', '-q', '-c', 'side')
        repository.commitFile('S', 'S\n')
        repository.git('switch', '-q', 'main')
        repository.commitFile('C', 'C\n')
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge', 'side')
    }

    const forks: [string, TestLine[], string][] = [
        [
            'moved',
            [
                ['pick', 'X'],
                ['pick', 'A'],
                ['pick', 'B'],
                ['pick', 'C']
            ],
            'X'
        ],
        [
            'squashed',
            [
                ['pick', 'A'],
                ['pick', 'B'],
                ['fixup', 'X'],
                ['pick', 'C']
            ],
            'B'
        ],
        [
            'dropped',
            [
                ['pick', 'A'],
                ['pick', 'B'],
                ['drop', 'X'],
                ['pick', 'C']
            ],
            'B'
        ]
    ]

    it.each(forks)(
        'keeps a side branch on the row it forked from when that row is %s',
        async (_how, lines, fork) => {
            forkedFromX()

            await runClean([...lines, ['merge', 'Merge']])

            expect(parentSubjects('HEAD^2')).toEqual([fork])
        }
    )

    it.each(forks)('builds the same side branch with git when that row is %s', async (_how, lines, fork) => {
        forkedFromX()
        const stopAt: TestLine[] = lines.map(([action, subject]) =>
            subject === 'C' ? ['edit', subject] : [action, subject]
        )

        await runWithGit([...stopAt, ['merge', 'Merge']])
        repository.git('rebase', '--continue')

        expect(parentSubjects('HEAD^2')).toEqual([fork])
    })

    it('rebuilds an octopus merge with git', async () => {
        repository.commitFile('A', 'A\n')
        for (const name of ['one', 'two']) {
            repository.git('switch', '-q', '-c', name, 'main')
            repository.commitFile(name, `${name}\n`)
        }
        repository.git('switch', '-q', 'main')
        repository.commitFile('M', 'M\n')
        repository.git('merge', '-q', '-m', 'Merge', 'one', 'two')

        const result = await runWithGit([
            ['reword', 'A', 'New A'],
            ['pick', 'M'],
            ['merge', 'Merge']
        ])

        expect(result).toMatchObject({ isStopped: false, isAtEdit: false, record: { exitCode: 0 } })
        expect(parentSubjects('HEAD')).toEqual(['M', 'one', 'two'])
        expect(repository.subjects()).toContain('New A')
    })

    it('folds a commit into a merge', async () => {
        withMerge()

        await runClean([
            ['pick', 'A'],
            ['pick', 'M'],
            ['merge', 'Merge'],
            ['squash', 'B']
        ])

        expect(message()).toBe('Merge\n\nB')
        expect(parentSubjects('HEAD')).toEqual(['M', 'S'])
    })

    it('folds a commit into a merge with git', async () => {
        withMerge()

        await runWithGit([
            ['edit', 'A'],
            ['pick', 'M'],
            ['merge', 'Merge'],
            ['squash', 'B']
        ])
        repository.git('rebase', '--continue')

        expect(message()).toBe('Merge\n\nB')
        expect(files()).toContain('B')
    })

    // git drops a commit that changes nothing, so the merge asks for its new message itself.
    it('adds the message of a squashed commit that changes nothing to a merge', async () => {
        withMerge()
        repository.git('commit', '-q', '--allow-empty', '-m', 'Empty')

        await runWithGit([
            ['edit', 'A'],
            ['pick', 'M'],
            ['merge', 'Merge'],
            ['squash', 'Empty'],
            ['pick', 'B']
        ])
        repository.git('rebase', '--continue')

        expect(message('HEAD~1')).toBe('Merge\n\nEmpty')
    })

    it.each(['squash', 'fixup'] as const)(
        'keeps the author and date of the commit a %s goes into',
        async (action) => {
            repository.commitFile('A', 'A\n')
            repository.writeFile('B', 'B\n')
            repository.git('add', 'B')
            repository.git(
                'commit',
                '-qm',
                'B',
                '--author=Other <other@example.com>',
                '--date=2020-01-01T00:00:00Z'
            )
            const authorOf = (): string => repository.git('log', '-1', '--format=%an %ae %at', 'HEAD')
            const author = repository.git('log', '-1', '--format=%an %ae %at', 'HEAD~1')

            await runClean([
                ['pick', 'A'],
                [action, 'B']
            ])

            expect(authorOf()).toBe(author)
        }
    )

    it('keeps a squash that cancels out as an empty commit', async () => {
        repository.commitFile('A', 'A\n')
        repository.git('rm', '-q', 'A')
        repository.git('commit', '-qm', 'Remove A')

        await runClean([
            ['pick', 'A'],
            ['fixup', 'Remove A']
        ])

        expect(repository.subjects()).toEqual(['A', 'First'])
        expect(files()).toEqual(['notes.txt'])
    })
})
