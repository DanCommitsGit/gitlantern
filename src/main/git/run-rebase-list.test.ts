import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { RebaseRequest, RebaseResult } from '../../shared/rebase-list'
import { readRebaseList } from './read-rebase-list'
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

    it('leaves a branch where it is when its commit leaves nothing before the new first commit', async () => {
        repository.git('rm', '-q', 'notes.txt')
        repository.git('commit', '-qm', 'Delete')
        const deletingHash = repository.hashOf('HEAD')
        repository.git('branch', 'at-delete')
        repository.commitFile('C', 'C\n')

        const result = await run(
            [
                ['pick', 'Delete'],
                ['pick', 'First'],
                ['edit', 'C']
            ],
            true
        )
        expect(result).toMatchObject({ isAtEdit: true })
        repository.git('rebase', '--continue')

        expect(repository.subjects()).toEqual(['C', 'First'])
        expect(repository.hashOf('at-delete')).toBe(deletingHash)
    })

    describe('onto another branch', () => {
        const onto = { kind: 'branch', name: 'main' } as const

        // The request for the list of `feature` onto main, with each line given as an action and a subject.
        async function ontoRequest(
            lines: TestLine[],
            keepsMerges = true,
            oldestHash?: string
        ): Promise<RebaseRequest> {
            const list = await readRebaseList(inRepository(), { onto, keepsMerges, oldestHash })
            const rows = list.rows.filter((row) => row.leftOut === null)
            // A copy not named in `lines` stays dropped, as the list opens.
            const dropped = rows.filter(
                (row) => row.isAlreadyThere && !lines.some(([, subject]) => subject === row.subject)
            )
            const allLines: TestLine[] = [...dropped.map((row): TestLine => ['drop', row.subject]), ...lines]
            return {
                headHash: list.headHash,
                baseHash: list.baseHash,
                onto: list.onto,
                keepsMerges,
                movesOtherBranches: true,
                lines: allLines.map(([action, subject]) => {
                    const commitHash = rows.find((row) => row.subject === subject)!.hash
                    return action === 'merge'
                        ? { kind: 'merge', commitHash }
                        : { kind: 'commit', action, commitHash, message: null }
                })
            }
        }

        // HEAD's commits and the branches, with each hash but the branches' own written as the commit's subject.
        function history(): string {
            const subjects = new Map(
                repository
                    .git('log', '--all', '--format=%H %s')
                    .split('\n')
                    .map((line) => [line.slice(0, 40), line.slice(41)])
            )
            const commits = repository.git('log', '--topo-order', '--format=%T %an %s / %P', 'HEAD')
            return (
                commits.replace(/(?<= \/ .*)[0-9a-f]{40}/g, (hash) => subjects.get(hash) ?? hash) +
                repository.git('for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads')
            )
        }

        // Runs the list without git's rebase, then with it, which an "edit" line brings in, and expects the same.
        async function runBothWays(
            lines: TestLine[],
            keepsMerges = true,
            oldestHash?: string
        ): Promise<RebaseResult> {
            const refs = repository
                .git('for-each-ref', '--format=update %(refname) %(objectname)', 'refs/heads')
                .trim()
            const request = await ontoRequest(lines, keepsMerges, oldestHash)
            const result = await runRebaseList(inRepository(), request)
            expect(result).toMatchObject({ isStopped: false, record: { exitCode: 0 } })
            const expected = history()

            repository.git('switch', '-q', '--detach')
            for (const update of refs.split('\n')) repository.git('update-ref', ...update.split(' ').slice(1))
            repository.git('switch', '-q', 'feature')
            const [first, ...others] = lines
            const stopping = await runRebaseList(
                inRepository(),
                await ontoRequest([['edit', first[1]], ...others], keepsMerges, oldestHash)
            )
            expect(stopping).toMatchObject({ isAtEdit: true })
            repository.git('rebase', '--continue')
            expect(history()).toBe(expected)
            return result
        }

        // Each commit of HEAD with its parents, and each branch with its commit, by subject.
        function graph(): string[] {
            const commits = repository
                .git('log', '--topo-order', '--format=%H%x09%s%x09%P', 'HEAD')
                .trim()
                .split('\n')
                .map((line) => line.split('\t'))
            const subjects = new Map(commits.map(([hash, subject]) => [hash, subject]))
            const subjectOf = (hash: string): string =>
                subjects.get(hash) ?? repository.git('log', '-1', '--format=%s', hash).trim()
            const branches = repository.git(
                'for-each-ref',
                '--format=%(refname:short): %(subject)',
                'refs/heads'
            )
            return [
                ...commits.map(([, subject, parents]) =>
                    [subject, ...(parents ?? '').split(' ').filter(Boolean).map(subjectOf)].join(' < ')
                ),
                ...branches.trim().split('\n')
            ]
        }

        const MERGE_KEPT = [
            'Merge side < F < Merge main into side',
            'Merge main into side < S < M2',
            'S < First',
            'F < M2',
            'M2 < M1',
            'M1 < First',
            'First',
            'feature: Merge side',
            'main: M2',
            'side: Merge main into side'
        ]
        const MERGE_LEFT_OUT = [
            'F < S',
            'S < M2',
            'M2 < M1',
            'M1 < First',
            'First',
            'feature: F',
            'main: M2',
            'side: Merge main into side'
        ]
        const HAND_MERGE_KEPT = [
            'F2 < Merge main',
            'Merge main < F1',
            'F1 < M2',
            'M2 < M1',
            'M1 < First',
            'First',
            'at-merge: Merge main',
            'feature: F2',
            'main: M2'
        ]

        // 'in memory' runs without git's rebase, and 'with git' brings it in by stopping to edit the first line.
        const WAYS = ['in memory', 'with git'] as const

        async function runOneWay(
            way: (typeof WAYS)[number],
            lines: TestLine[],
            keepsMerges = true
        ): Promise<void> {
            const [first, ...others] = lines
            const request = await ontoRequest(
                way === 'with git' ? [['edit', first[1]], ...others] : lines,
                keepsMerges
            )
            const result = await runRebaseList(inRepository(), request)
            if (way === 'in memory') {
                expect(result).toMatchObject({ isStopped: false, record: { exitCode: 0 } })
                return
            }
            expect(result).toMatchObject({ isAtEdit: true })
            repository.git('rebase', '--continue')
        }

        // main gets M1, a copy of feature's "Copied", and M2. feature has F1, "Copied", a side branch from First with
        // S1, and F2.
        function diverged(): void {
            repository.git('switch', '-q', '-c', 'feature')
            repository.commitFile('F1', 'F1\n')
            repository.commitFile('copied', 'copied\n', 'Copied')
            repository.git('branch', 'at-copied')
            repository.git('switch', '-q', '-c', 'side', 'main')
            repository.commitFile('S1', 'S1\n')
            repository.git('switch', '-q', 'feature')
            repository.git('merge', '-q', '--no-ff', '-m', 'Merge side', 'side')
            repository.commitFile('F2', 'F2\n')
            repository.git('switch', '-q', 'main')
            repository.commitFile('M1', 'M1\n')
            repository.git('cherry-pick', repository.hashOf('at-copied'))
            repository.commitFile('M2', 'M2\n')
            repository.git('switch', '-q', 'feature')
        }

        it('moves the rows and a side branch from the merge base, leaving out a copy', async () => {
            diverged()
            const copiedHash = repository.hashOf('at-copied')

            const result = await runBothWays([
                ['pick', 'F1'],
                ['merge', 'Merge side'],
                ['pick', 'F2']
            ])

            expect(result.record.exactCommand).toContain('update-ref')
            expect(result.record.typedCommand).toBe('git rebase -i --rebase-merges --update-refs main')
            expect(repository.subjects()).toEqual([
                'F2',
                'Merge side',
                'S1',
                'F1',
                'M2',
                'Copied',
                'M1',
                'First'
            ])
            expect(parentSubjects('side')).toEqual(['M2'])
            expect(repository.hashOf('at-copied')).toBe(copiedHash)
        })

        it('leaves merges out, with every commit a row that can go anywhere', async () => {
            diverged()

            await runBothWays(
                [
                    ['pick', 'S1'],
                    ['pick', 'F2'],
                    ['pick', 'F1']
                ],
                false
            )

            expect(repository.subjects()).toEqual(['F1', 'F2', 'S1', 'M2', 'Copied', 'M1', 'First'])
        })

        // side merges main at M1 and feature merges side. main changes the same file again afterwards.
        describe.each(WAYS)('%s', (way) => {
            it.each([true, false])(
                'keeps what main changed after it was merged in, keeping merges: %s',
                async (keepsMerges) => {
                    repository.git('switch', '-q', '-c', 'side')
                    repository.commitFile('S', 'S\n')
                    repository.git('switch', '-q', 'main')
                    repository.commitFile('notes.txt', tenLines({ 5: 'one' }), 'M1')
                    repository.git('switch', '-q', 'side')
                    repository.git('merge', '-q', '--no-ff', '-m', 'Merge main into side', 'main')
                    repository.git('switch', '-q', '-c', 'feature', 'main~1')
                    repository.commitFile('F', 'F\n')
                    repository.git('merge', '-q', '--no-ff', '-m', 'Merge side', 'side')
                    repository.git('switch', '-q', 'main')
                    repository.commitFile('notes.txt', tenLines({ 5: 'two' }), 'M2')
                    repository.git('switch', '-q', 'feature')

                    await runOneWay(
                        way,
                        keepsMerges
                            ? [
                                  ['pick', 'F'],
                                  ['merge', 'Merge side']
                              ]
                            : [
                                  ['pick', 'S'],
                                  ['pick', 'F']
                              ],
                        keepsMerges
                    )

                    expect(repository.read('notes.txt')).toBe(tenLines({ 5: 'two' }))
                    expect(files()).toEqual(expect.arrayContaining(['F', 'S']))
                    expect(graph()).toEqual(keepsMerges ? MERGE_KEPT : MERGE_LEFT_OUT)
                }
            )

            it('keeps a merge of main that was changed by hand as a line', async () => {
                mergeMainByHand()

                await runOneWay(way, [
                    ['pick', 'F1'],
                    ['merge', 'Merge main'],
                    ['pick', 'F2']
                ])

                expect(files()).toContain('HAND')
                expect(graph()).toEqual(HAND_MERGE_KEPT)
            })
        })

        // feature has F1, a merge of main with a file added by hand, and F2. main has M1 and M2.
        function mergeMainByHand(): void {
            repository.git('switch', '-q', '-c', 'feature')
            repository.commitFile('F1', 'F1\n')
            repository.git('switch', '-q', 'main')
            repository.commitFile('M1', 'M1\n')
            repository.git('switch', '-q', 'feature')
            repository.git('merge', '-q', '--no-ff', '--no-commit', 'main')
            repository.writeFile('HAND', 'hand\n')
            repository.git('add', 'HAND')
            repository.git('commit', '-qm', 'Merge main')
            repository.git('switch', '-q', 'main')
            repository.commitFile('M2', 'M2\n')
            repository.git('switch', '-q', 'feature')
            repository.git('branch', 'at-merge')
            repository.commitFile('F2', 'F2\n')
        }

        it('leaves out a merge of main that nobody changed, and moves its branch with the commit before', async () => {
            repository.git('switch', '-q', '-c', 'feature')
            repository.git('switch', '-q', 'main')
            repository.commitFile('M1', 'M1\n')
            repository.commitFile('M2', 'M2\n')
            repository.git('switch', '-q', '-c', 'again', 'main~2')
            repository.git('switch', '-q', 'feature')
            repository.commitFile('G', 'G\n')
            repository.git('merge', '-q', '--no-ff', '-m', 'Merge again', 'main~1')
            repository.git('branch', 'at-merge')

            const list = await readRebaseList(inRepository(), { onto, keepsMerges: true })

            expect(list.rows.map((row) => [row.subject, row.leftOut])).toEqual([
                ['Merge again', 'merge'],
                ['G', null]
            ])
            expect(list.movableBranches).toEqual({ [list.rows[0].hash]: ['at-merge'] })
        })

        it('leaves a side branch forked below the merge base where it is', async () => {
            repository.commitFile('Old', 'Old\n')
            repository.git('switch', '-q', '-c', 'side', 'main~1')
            repository.commitFile('S', 'S\n')
            repository.git('switch', '-q', '-c', 'feature', 'main')
            repository.commitFile('F', 'F\n')
            repository.git('merge', '-q', '--no-ff', '-m', 'Merge side', 'side')
            repository.git('switch', '-q', 'main')
            repository.commitFile('M', 'M\n')
            repository.git('switch', '-q', 'feature')

            await runBothWays([
                ['pick', 'F'],
                ['merge', 'Merge side']
            ])

            expect(parentSubjects('HEAD^2')).toEqual(['First'])
        })

        it('builds a side commit from a dropped copy on the commit before', async () => {
            repository.git('switch', '-q', '-c', 'feature')
            repository.commitFile('F1', 'F1\n')
            repository.commitFile('copied', 'copied\n', 'Copied')
            repository.git('switch', '-q', '-c', 'side')
            repository.commitFile('S', 'S\n')
            repository.git('switch', '-q', 'feature')
            repository.commitFile('F2', 'F2\n')
            repository.git('merge', '-q', '--no-ff', '-m', 'Merge side', 'side')
            repository.git('switch', '-q', 'main')
            repository.commitFile('M', 'M\n')
            repository.git('cherry-pick', repository.hashOfSubject('Copied'))
            repository.git('switch', '-q', 'feature')

            await runBothWays([
                ['pick', 'F1'],
                ['drop', 'Copied'],
                ['pick', 'F2'],
                ['merge', 'Merge side']
            ])

            expect(parentSubjects('HEAD^2')).toEqual(['F1'])
        })

        it('moves to the branch when it has every commit, and refuses once the branch moved or is gone', async () => {
            repository.git('branch', 'feature')
            repository.commitFile('M', 'M\n')
            repository.git('switch', '-q', 'feature')

            const request = await ontoRequest([])
            repository.git('update-ref', 'refs/heads/main', 'main~1')
            await expect(runRebaseList(inRepository(), request)).rejects.toThrow(
                'The branch main moved. Press Cancel, then start the interactive rebase again.'
            )
            repository.git('update-ref', '-d', 'refs/heads/main')
            await expect(runRebaseList(inRepository(), request)).rejects.toThrow(
                "The branch main doesn't exist"
            )
            repository.git('update-ref', 'refs/heads/main', request.onto!.commitHash)
            await runRebaseList(inRepository(), request)

            expect(repository.subjects()).toEqual(['M', 'First'])
        })

        // feature starts with O1 and O2, which main has squashed into one commit. Then it has S1, a merged side branch
        // from O2, S2, and a merged branch from First, which stays there.
        it('leaves off the commits older than the oldest row, so a squash-merged base does not conflict', async () => {
            repository.git('switch', '-q', '-c', 'feature')
            repository.commitFile('notes.txt', tenLines({ 5: 'o1' }), 'O1')
            repository.commitFile('notes.txt', tenLines({ 5: 'o2' }), 'O2')
            const oldHash = repository.hashOf('HEAD')
            repository.commitFile('S1', 'S1\n')
            repository.git('switch', '-q', '-c', 'side', oldHash)
            repository.commitFile('S', 'S\n')
            repository.git('switch', '-q', 'feature')
            repository.git('merge', '-q', '--no-ff', '-m', 'Merge side', 'side')
            repository.commitFile('S2', 'S2\n')
            repository.git('switch', '-q', '-c', 'below', 'main')
            repository.commitFile('T', 'T\n')
            repository.git('switch', '-q', 'feature')
            repository.git('merge', '-q', '--no-ff', '-m', 'Merge below', 'below')
            repository.git('switch', '-q', 'main')
            repository.commitFile('notes.txt', tenLines({ 5: 'o2' }), 'Squashed old')
            repository.git('switch', '-q', 'feature')
            const oldestHash = repository.hashOfSubject('S1')

            const list = await readRebaseList(inRepository(), { onto, keepsMerges: true, oldestHash })
            expect(list).toMatchObject({ baseHash: oldHash, leftOffCount: 2, onto: { oldestHash } })
            expect(list.rows.map((row) => row.subject)).toEqual(['Merge below', 'S2', 'Merge side', 'S1'])

            const result = await runBothWays(
                [
                    ['pick', 'S1'],
                    ['merge', 'Merge side'],
                    ['pick', 'S2'],
                    ['merge', 'Merge below']
                ],
                true,
                oldestHash
            )

            expect(result.record.typedCommand).toBe(
                `git rebase -i --rebase-merges --update-refs --onto main ${oldHash.slice(0, 7)}`
            )
            expect(parentSubjects('HEAD^2')).toEqual(['First'])
            expect(parentSubjects('side')).toEqual(['Squashed old'])
            expect(repository.git('log', '--first-parent', '--format=%s').trim().split('\n')).toEqual([
                'Merge below',
                'S2',
                'Merge side',
                'S1',
                'Squashed old',
                'First'
            ])
        })

        it('drops a copy unless it is set to pick, and moves to the branch when nothing is left', async () => {
            repository.git('switch', '-q', '-c', 'feature')
            repository.commitFile('copied', 'copied\n', 'Copied')
            const headHash = repository.hashOf('HEAD')
            repository.git('switch', '-q', 'main')
            repository.commitFile('M', 'M\n')
            repository.git('cherry-pick', headHash)
            repository.git('revert', '--no-edit', 'HEAD')
            repository.git('switch', '-q', 'feature')

            await runRebaseList(inRepository(), await ontoRequest([]))
            expect(repository.hashOf('HEAD')).toBe(repository.hashOf('main'))
            await expect(runRebaseList(inRepository(), await ontoRequest([]))).rejects.toThrow(
                'Nothing in the list changed'
            )

            repository.git('reset', '-q', '--hard', headHash)
            await runRebaseList(inRepository(), await ontoRequest([['pick', 'Copied']]))
            expect(repository.read('copied')).toBe('copied\n')
        })

        it.each([
            ['remoteBranch', 'origin/main', 'refs/remotes/origin/main'],
            ['tag', 'v1', 'refs/tags/v1'],
            ['commit', '', '']
        ] as const)('rebases onto a %s', async (kind, name, ref) => {
            repository.git('branch', 'feature')
            repository.commitFile('M', 'M\n')
            const commitHash = repository.hashOf('HEAD')
            if (ref !== '') repository.git('update-ref', ref, commitHash)
            repository.git('switch', '-q', 'feature')
            repository.commitFile('F', 'F\n')
            const place = { kind, name: name || commitHash }

            const list = await readRebaseList(inRepository(), { onto: place, keepsMerges: null })
            const result = await runRebaseList(inRepository(), {
                headHash: list.headHash,
                baseHash: list.baseHash,
                onto: list.onto,
                keepsMerges: list.keepsMerges,
                movesOtherBranches: false,
                lines: [{ kind: 'commit', action: 'pick', commitHash: list.headHash, message: null }]
            })

            expect(result.record.typedCommand).toBe(`git rebase -i ${name || commitHash.slice(0, 7)}`)
            expect(repository.subjects()).toEqual(['F', 'M', 'First'])
        })

        it.each([true, false])('takes an unrelated history, keeping merges: %s', async (keepsMerges) => {
            repository.git('switch', '-q', '--orphan', 'feature')
            repository.commitFile('O1', 'O1\n')
            repository.commitFile('O2', 'O2\n')

            await runBothWays(
                [
                    ['pick', 'O1'],
                    ['pick', 'O2']
                ],
                keepsMerges
            )

            expect(repository.subjects()).toEqual(['O2', 'O1', 'First'])
        })
    })
})
