import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { dropCommit } from './drop-commit'
import { includedGit } from './included-git'
import { readOperation } from './operation'
import { runRebaseList } from './run-rebase-list'
import type { Git, GitRepository } from './run-git'
import {
    createRebaseTestRepository,
    tenLines,
    type RebaseTestRepository,
    type TestLine
} from './test-rebase-repository'
import { isolateGitEnvironment, testGitPath } from './test-repository'

describe.each(['installed', 'included'])(
    'conflicts resolved by hand in a merge, with the %s git',
    (source) => {
        let repository: RebaseTestRepository
        let git: Git

        function inRepository(): GitRepository {
            return { ...git, repositoryPath: repository.path }
        }

        async function drop(subject: string): ReturnType<typeof dropCommit> {
            return dropCommit(inRepository(), {
                commitHash: repository.hashOfSubject(subject),
                headHash: repository.hashOf('HEAD'),
                movesOtherBranches: false
            })
        }

        function carryOn(path: string, contents: string): void {
            repository.writeFile(path, contents)
            repository.git('add', path)
            repository.git('-c', 'core.editor=true', 'rebase', '--continue')
        }

        // `keepsMerge` is whether git has made the merge again, so that skipping keeps it.
        async function expectStopAtMerge(keepsMerge = true): Promise<void> {
            const operation = await readOperation(inRepository(), null, true)
            expect(operation!.stoppedAt!.summary).toBe('Merge')
            expect(operation!.isAtMergeEdits).toBe(keepsMerge || undefined)
        }

        // Commits "Side" on a branch and "Main" on main with `change`, then merges them.
        function merge(change: (side: 'side' | 'main') => void, resolve: () => void): void {
            repository.git('switch', '-q', '-c', 'side')
            change('side')
            repository.git('switch', '-q', 'main')
            change('main')
            expect(() => repository.git('merge', '-q', 'side')).toThrow()
            resolve()
            repository.git('add', '-A')
            repository.git('commit', '-qm', 'Merge')
        }

        function commitNotes(side: 'side' | 'main'): void {
            const subject = side === 'side' ? 'Side' : 'Main'
            repository.commitFile('notes.txt', tenLines({ 5: side }), subject)
        }

        beforeAll(async () => {
            isolateGitEnvironment()
            git = source === 'included' ? await includedGit(testGitPath()) : { gitPath: testGitPath() }
        })

        beforeEach(() => {
            repository = createRebaseTestRepository()
            repository.commitFile('notes.txt', tenLines(), 'First')
        })

        afterEach(() => {
            repository.remove()
        })

        describe('that no longer happen', () => {
            beforeEach(() => {
                repository.commitFile('x', 'zero\n', 'Zero')
                repository.commitFile('x', 'one\n', 'One')
                repository.commitFile('x', 'two\n', 'Two')
                merge(commitNotes, () => {
                    repository.writeFile('notes.txt', tenLines({ 5: 'resolved by hand' }))
                    repository.writeFile('HAND', 'hand\n')
                })
                repository.commitFile('B', 'B\n')
            })

            function expectResolutionOffered(): void {
                expect(repository.read('notes.txt')).toContain('\nside\n')
                expect(repository.read('notes.txt')).toContain('\nresolved by hand\n')
            }

            function expectResolutionKept(): void {
                expect(repository.subjects()[1]).toBe('Merge')
                expect(repository.git('show', 'HEAD~1:notes.txt')).toContain('resolved by hand')
                expect(repository.git('show', 'HEAD~1:HAND')).toBe('hand\n')
                expect(repository.git('status', '--porcelain')).toBe('')
            }

            it('stops a list at the merge, after an earlier conflict', async () => {
                await runRebaseList(
                    inRepository(),
                    repository.request([
                        ['pick', 'Zero'],
                        ['drop', 'One'],
                        ['pick', 'Two'],
                        ['drop', 'Main'],
                        ['merge', 'Merge'],
                        ['pick', 'B']
                    ])
                )
                expect(() => carryOn('x', 'two\n')).toThrow()

                await expectStopAtMerge()
                expectResolutionOffered()
                carryOn('notes.txt', tenLines({ 5: 'resolved by hand' }))
                expectResolutionKept()
            })

            it('stops Drop at the merge', async () => {
                expect(await drop('Main')).toMatchObject({ isStopped: true, hasConflicts: true })

                await expectStopAtMerge()
                expectResolutionOffered()
                carryOn('notes.txt', tenLines({ 5: 'resolved by hand' }))
                expectResolutionKept()
            })
        })

        it('keeps the resolution of a file whose conflict is gone, next to one that still conflicts', async () => {
            repository.commitFile('y', 'base\n', 'Base')
            repository.git('switch', '-q', '-c', 'side')
            repository.writeFile('y', 'side\n')
            repository.writeFile('notes.txt', tenLines({ 5: 'side' }))
            repository.git('commit', '-qam', 'Side')
            repository.git('switch', '-q', 'main')
            repository.commitFile('notes.txt', tenLines({ 5: 'main' }), 'Main')
            repository.commitFile('y', 'main\n', 'Why')
            expect(() => repository.git('merge', '-q', 'side')).toThrow()
            repository.writeFile('notes.txt', tenLines({ 5: 'resolved notes' }))
            repository.writeFile('y', 'resolved y\n')
            repository.git('commit', '-qam', 'Merge')

            await runRebaseList(
                inRepository(),
                repository.request([
                    ['pick', 'Main'],
                    ['drop', 'Why'],
                    ['merge', 'Merge']
                ])
            )
            expect(() => carryOn('notes.txt', tenLines({ 5: 'resolved again' }))).toThrow()

            await expectStopAtMerge()
            expect(repository.read('y')).toContain('resolved y')
            carryOn('y', 'resolved y\n')
            expect(repository.read('notes.txt')).toContain('resolved again')
        })

        it('stops when a file kept against its deletion would be deleted', async () => {
            repository.commitFile('kept', 'base\n', 'Base')
            repository.git('switch', '-q', '-c', 'side')
            repository.git('rm', '-q', 'kept')
            repository.git('commit', '-qm', 'Side')
            repository.git('switch', '-q', 'main')
            repository.commitFile('kept', 'changed\n', 'Change')
            expect(() => repository.git('merge', '-q', 'side')).toThrow()
            repository.git('add', 'kept')
            repository.git('commit', '-qm', 'Merge')

            expect(await drop('Change')).toMatchObject({ isStopped: true, hasConflicts: true })
            await expectStopAtMerge()
        })

        it('stops when a binary file resolved with ours would become theirs', async () => {
            repository.commitFile('binary', 'base\0', 'Base')
            merge(
                (side) => repository.commitFile('binary', `${side}\0`, side === 'side' ? 'Side' : 'Main'),
                () => repository.git('checkout', '-q', '--ours', 'binary')
            )

            expect(await drop('Main')).toMatchObject({ isStopped: true, hasConflicts: true })
            await expectStopAtMerge()
        })

        it('stops when a file resolved as empty would not be', async () => {
            merge(commitNotes, () => repository.writeFile('notes.txt', ''))

            expect(await drop('Main')).toMatchObject({ isStopped: true, hasConflicts: true })
            await expectStopAtMerge()
        })

        it('does not stop when the new merge gives what was resolved', async () => {
            merge(commitNotes, () => repository.writeFile('notes.txt', tenLines({ 5: 'side' })))

            expect(await drop('Main')).toMatchObject({ isStopped: false, record: { exitCode: 0 } })
            expect(repository.subjects()[0]).toBe('Merge')
            expect(repository.read('notes.txt')).toBe(tenLines({ 5: 'side' }))
        })

        // "Same" makes the change "Side" makes, so with "Same" moved below "A", "Side" is empty and git skips the merge.
        it('stops in place of a merge that git skips', async () => {
            repository.commitFile('A', 'A\n')
            repository.git('switch', '-q', '-c', 'side')
            repository.commitFile('notes.txt', tenLines({ 5: 'side' }), 'Side')
            repository.git('switch', '-q', 'main')
            repository.commitFile('notes.txt', tenLines({ 5: 'side' }), 'Same')
            repository.commitFile('notes.txt', tenLines({ 5: 'main' }), 'Main')
            expect(() => repository.git('merge', '-q', 'side')).toThrow()
            repository.writeFile('notes.txt', tenLines({ 5: 'by hand' }))
            repository.writeFile('HAND', 'hand\n')
            repository.git('add', '-A')
            repository.git('commit', '-qm', 'Merge')

            const result = await runRebaseList(
                inRepository(),
                repository.request([
                    ['pick', 'Same'],
                    ['pick', 'A'],
                    ['drop', 'Main'],
                    ['merge', 'Merge']
                ])
            )

            expect(result).toMatchObject({ isStopped: true, hasConflicts: true })
            await expectStopAtMerge(false)
            carryOn('notes.txt', tenLines({ 5: 'by hand' }))
            expect(repository.subjects()).toEqual(['Merge', 'A', 'Same', 'First'])
            expect(repository.git('ls-tree', '--name-only', 'HEAD~1')).not.toContain('HAND')
        })

        it('keeps the hash of a merge whose parents stay', async () => {
            merge(commitNotes, () => repository.writeFile('notes.txt', tenLines({ 5: 'by hand' })))
            const mergeHash = repository.hashOf('HEAD')
            repository.commitFile('B', 'B\n')

            const lines: TestLine[] = [
                ['pick', 'Main'],
                ['merge', 'Merge'],
                ['edit', 'B']
            ]
            await runRebaseList(inRepository(), repository.request(lines))

            expect(repository.hashOf('HEAD~1')).toBe(mergeHash)
        })
    }
)
