import { describe, expect, it } from 'vitest'
import { readRebaseList } from './read-rebase-list'
import { runRebaseList } from './run-rebase-list'
import { tenLines, type RebaseTestRepository, type TestLine } from './test-rebase-repository'
import { setUpRebaseList } from './test-run-rebase-list'
import { createOntoRuns, onto } from './test-run-rebase-list-onto'

describe.each(['installed', 'included'])('running a rebase list with the %s git', (source) => {
    let repository: RebaseTestRepository
    const { inRepository, files, parentSubjects } = setUpRebaseList(
        source,
        () => repository,
        (created) => (repository = created)
    )

    describe('onto another branch', () => {
        const { ontoRequest, runBothWays } = createOntoRuns(() => repository, inRepository)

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

            it('leaves out how a conflict with main was resolved', async () => {
                repository.git('switch', '-q', '-c', 'feature')
                repository.commitFile('notes.txt', tenLines({ 5: 'feature' }), 'F')
                repository.git('switch', '-q', 'main')
                repository.commitFile('notes.txt', tenLines({ 5: 'main' }), 'M1')
                repository.git('switch', '-q', 'feature')
                expect(() => repository.git('merge', '-q', 'main')).toThrow()
                repository.writeFile('notes.txt', tenLines({ 5: 'by hand' }))
                repository.writeFile('HAND', 'hand\n')
                repository.git('add', 'notes.txt', 'HAND')
                repository.git('commit', '-qm', 'Merge main')
                repository.git('switch', '-q', 'main')
                repository.commitFile('notes.txt', tenLines(), 'M2')
                repository.git('switch', '-q', 'feature')

                await runOneWay(way, [
                    ['pick', 'F'],
                    ['merge', 'Merge main']
                ])

                expect(repository.git('status', '--porcelain')).toBe('')
                expect(files()).toContain('HAND')
                expect(repository.read('notes.txt')).toBe(tenLines({ 5: 'feature' }))
            })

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

        it('leaves out a merge of main where only a conflict was resolved', async () => {
            repository.git('switch', '-q', '-c', 'feature')
            repository.commitFile('notes.txt', tenLines({ 5: 'feature' }), 'F')
            repository.git('switch', '-q', 'main')
            repository.commitFile('notes.txt', tenLines({ 5: 'main' }), 'M1')
            repository.git('switch', '-q', 'feature')
            expect(() => repository.git('merge', '-q', 'main')).toThrow()
            repository.writeFile('notes.txt', tenLines({ 5: 'by hand' }))
            repository.git('commit', '-qam', 'Merge main')

            const list = await readRebaseList(inRepository(), { onto, keepsMerges: true })

            expect(list.rows.map((row) => [row.subject, row.leftOut])).toEqual([
                ['Merge main', 'merge'],
                ['F', null]
            ])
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
    })
})
