import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { dropCommit } from './drop-commit'
import { includedGit } from './included-git'
import { readOperation } from './operation'
import type { Operation } from '../../shared/repository-types'
import { readRebasePreview, runRebaseList } from './run-rebase-list'
import type { Git, GitRepository } from './run-git'
import {
    createRebaseTestRepository,
    tenLines,
    type RebaseTestRepository,
    type TestLine
} from './test-rebase-repository'
import { isolateGitEnvironment, testGitPath } from './test-repository'

describe.each(['installed', 'included'])('changes made by hand in a merge, with the %s git', (source) => {
    let repository: RebaseTestRepository
    let git: Git

    function inRepository(): GitRepository {
        return { ...git, repositoryPath: repository.path }
    }

    function message(revision = 'HEAD'): string {
        return repository.git('log', '-1', '--format=%B', revision).trimEnd()
    }

    beforeAll(async () => {
        isolateGitEnvironment()
        git = source === 'included' ? await includedGit(testGitPath()) : { gitPath: testGitPath() }
    })

    // First, A, then "Merge" of a side branch with S, which adds the file HAND and changes a line of notes.txt.
    beforeEach(() => {
        repository = createRebaseTestRepository()
        repository.commitFile('notes.txt', tenLines(), 'First')
        repository.commitFile('A', 'A\n')
        repository.git('switch', '-q', '-c', 'side')
        repository.commitFile('S', 'S\n')
        repository.git('switch', '-q', 'main')
        repository.commitFile('M', 'M\n')
        repository.git('merge', '-q', '--no-ff', '--no-commit', 'side')
        repository.writeFile('HAND', 'hand\n')
        repository.writeFile('notes.txt', tenLines({ 5: 'by hand' }))
        repository.git('add', 'HAND', 'notes.txt')
        repository.git('commit', '-qm', 'Merge')
        repository.commitFile('B', 'B\n')
    })

    afterEach(() => {
        repository.remove()
    })

    async function run(lines: TestLine[]): Promise<void> {
        const result = await runRebaseList(inRepository(), repository.request(lines))
        expect(result.record.exactCommand).toContain(' rebase ')
    }

    function expectHandChanges(revision = 'HEAD'): void {
        expect(repository.git('show', `${revision}:HAND`)).toBe('hand\n')
        expect(repository.git('show', `${revision}:notes.txt`)).toContain('by hand')
    }

    it('keeps them when git makes the merge again', async () => {
        await run([
            ['reword', 'A', 'New A'],
            ['edit', 'M'],
            ['merge', 'Merge'],
            ['pick', 'B']
        ])
        repository.git('commit', '-q', '--amend', '-m', 'New M')
        repository.git('-c', 'core.editor=true', 'rebase', '--continue')

        expectHandChanges()
        expect(repository.subjects()).toContain('New M')
        expect(message('HEAD~1')).toBe('Merge')
        expect(repository.git('rev-list', '--count', 'HEAD~2..HEAD~1').trim()).toBe('2')
    })

    it('leaves a merge whose parents stay as it is', async () => {
        const mergeHash = repository.hashOf('HEAD~1')

        await run([
            ['pick', 'A'],
            ['pick', 'M'],
            ['merge', 'Merge'],
            ['edit', 'B']
        ])

        expect(repository.hashOf('HEAD~1')).toBe(mergeHash)
    })

    it('keeps them with a new message on the merge and a commit folded into it', async () => {
        await run([
            ['edit', 'A'],
            ['pick', 'M'],
            ['merge', 'Merge'],
            ['squash', 'B']
        ])
        repository.git('commit', '-q', '--amend', '-m', 'New A')
        repository.git('-c', 'core.editor=true', 'rebase', '--continue')

        expectHandChanges()
        expect(message()).toBe('Merge\n\nB')
    })

    it('keeps them on a merge inside a merged branch', async () => {
        repository.git('switch', '-q', '-c', 'outer', 'HEAD~1')
        repository.git('switch', '-q', 'main')
        repository.git('reset', '-q', '--hard', 'HEAD~1')
        repository.commitFile('C', 'C\n')
        repository.git('switch', '-q', 'outer')
        repository.commitFile('O', 'O\n')
        repository.git('switch', '-q', 'main')
        repository.git('reset', '-q', '--hard', repository.hashOfSubject('M'))
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge outer', 'outer')

        await run([
            ['edit', 'A'],
            ['reword', 'M', 'New M'],
            ['merge', 'Merge outer']
        ])
        repository.git('-c', 'core.editor=true', 'rebase', '--continue')

        expectHandChanges()
    })

    // The list changes line 5 as well, under the merge, so the change by hand conflicts.
    describe('that conflict', () => {
        beforeEach(() => {
            repository.git('reset', '-q', '--hard', repository.hashOfSubject('M'))
            repository.commitFile('notes.txt', tenLines({ 5: 'one' }), 'One')
            repository.commitFile('notes.txt', tenLines({ 5: 'two' }), 'Change')
            repository.git('switch', '-q', '-c', 'other', 'HEAD~1')
            repository.commitFile('O', 'O\n')
            repository.git('switch', '-q', 'main')
            repository.git('merge', '-q', '--no-ff', '--no-commit', 'other')
            repository.writeFile('notes.txt', tenLines({ 5: 'by hand' }))
            repository.git('add', 'notes.txt')
            repository.git('commit', '-qm', 'Merge 2')
        })

        const withoutChange: TestLine[] = [
            ['pick', 'A'],
            ['pick', 'M'],
            ['pick', 'One'],
            ['drop', 'Change'],
            ['merge', 'Merge 2']
        ]

        // Stops at an "edit" line first, so git's rebase runs the list.
        async function stopAtMerge(): Promise<Operation> {
            const request = repository.request([['edit', 'A'], ...withoutChange.slice(1)])
            const mergeHash = repository.hashOf('HEAD')
            expect((await readRebasePreview(inRepository(), request)).conflict).toEqual({
                commitHash: mergeHash,
                paths: ['notes.txt']
            })
            await runRebaseList(inRepository(), request)
            expect(() => repository.git('-c', 'core.editor=true', 'rebase', '--continue')).toThrow()
            return (await readOperation(inRepository(), null, true))!
        }

        it('previews the merge and names it at the stop, with its message', async () => {
            const operation = await stopAtMerge()

            expect(operation.stoppedAt!.summary).toBe('Merge 2')
            expect(operation.message.summary).toBe('Merge 2')
            expect(operation.canSkip).toBe(true)
        })

        it('keeps the merge without the changes when they are skipped', async () => {
            await stopAtMerge()

            repository.git('rebase', '--skip')

            expect(message()).toBe('Merge 2')
            expect(repository.git('show', 'HEAD:notes.txt')).toBe(tenLines({ 5: 'one' }))
            expect(repository.git('status', '--porcelain')).toBe('')
        })
    })

    // "Side" and "Main" change the same line, and the merge was resolved by hand. Without "Main" nothing conflicts.
    it('previews and stops at a merge whose resolution git would otherwise lose', async () => {
        repository.git('reset', '-q', '--hard', repository.hashOfSubject('First'))
        repository.git('switch', '-q', '-c', 'resolved')
        repository.commitFile('notes.txt', tenLines({ 5: 'side' }), 'Side')
        repository.git('switch', '-q', 'main')
        repository.commitFile('notes.txt', tenLines({ 5: 'main' }), 'Main')
        expect(() => repository.git('merge', '-q', 'resolved')).toThrow()
        repository.writeFile('notes.txt', tenLines({ 5: 'resolved by hand' }))
        repository.git('commit', '-qam', 'Merge 4')
        const request = repository.request([
            ['drop', 'Main'],
            ['merge', 'Merge 4']
        ])

        expect((await readRebasePreview(inRepository(), request)).conflict).toEqual({
            commitHash: repository.hashOf('HEAD'),
            paths: ['notes.txt']
        })
        expect(await runRebaseList(inRepository(), request)).toMatchObject({ hasConflicts: true })
        const operation = await readOperation(inRepository(), null, true)
        expect(operation!.stoppedAt!.summary).toBe('Merge 4')
        expect(repository.read('notes.txt')).toContain('resolved by hand')
    })

    // A new message makes git ask at the merge, and the hand changes then change nothing.
    it('leaves only the new message on a merge whose parents stay', async () => {
        repository.git('commit', '-q', '--allow-empty', '-m', 'Empty')

        await run([
            ['pick', 'A'],
            ['pick', 'M'],
            ['merge', 'Merge'],
            ['squash', 'Empty'],
            ['edit', 'B']
        ])
        repository.git('-c', 'core.editor=true', 'rebase', '--continue')

        expectHandChanges()
        expect(message('HEAD~1')).toBe('Merge\n\nEmpty')
    })

    // "Same" adds what the side branch adds. Below the fork it leaves the branch nothing, and git skips the merge.
    describe('when the merged branch has nothing left', () => {
        beforeEach(() => {
            repository.git('reset', '-q', '--hard', repository.hashOfSubject('First'))
            repository.commitFile('A', 'A\n')
            repository.git('switch', '-q', '-c', 'emptied')
            repository.commitFile('same', 'same\n', 'Side')
            repository.git('switch', '-q', 'main')
            repository.commitFile('same', 'same\n', 'Same')
            repository.git('merge', '-q', '--no-ff', '--no-commit', 'emptied')
            repository.writeFile('HAND', 'hand\n')
            repository.git('add', 'HAND')
            repository.git('commit', '-qm', 'Merge 5')
        })

        function addRowsAbove(): void {
            repository.commitFile('B', 'B\n')
            repository.commitFile('C', 'C\n')
        }

        function history(): string {
            return repository.git('log', '--format=%T %an %B')
        }

        // The history the list makes without git's rebase, and with it, which an "edit" line brings in.
        async function expectSameHistory(lines: TestLine[]): Promise<void> {
            const headHash = repository.hashOf('HEAD')
            const request = repository.request(lines)
            await runRebaseList(inRepository(), request)
            const expected = history()
            repository.git('reset', '-q', '--hard', headHash)

            await run(lines.map((line) => (line[1] === 'A' ? ['edit', 'A'] : line)))
            repository.git('-c', 'core.editor=true', 'rebase', '--continue')

            expect(history()).toBe(expected)
        }

        const moved: TestLine[] = [
            ['pick', 'Same'],
            ['pick', 'A'],
            ['merge', 'Merge 5']
        ]

        it('gives the hand changes a commit of their own', async () => {
            addRowsAbove()

            await expectSameHistory([...moved, ['pick', 'B'], ['pick', 'C']])

            expect(message('HEAD~2')).toBe('Merge 5')
        })

        it('keeps the new message and the row folded into the merge', async () => {
            addRowsAbove()

            await expectSameHistory([...moved, ['squash', 'B', 'Both'], ['pick', 'C']])
        })

        it('keeps the message a squash into the merge makes', async () => {
            addRowsAbove()

            await expectSameHistory([...moved, ['squash', 'B'], ['pick', 'C']])
        })

        it('keeps the row folded into the merge when there are no hand changes', async () => {
            repository.git('rm', '-q', 'HAND')
            repository.git('commit', '-q', '--amend', '--no-edit')
            addRowsAbove()

            await expectSameHistory([...moved, ['fixup', 'B'], ['pick', 'C']])
        })
    })

    // Without the dropped commit, "Later" conflicts, so Drop runs git's rebase.
    it.each([
        ['a commit on the main line', 'Base'],
        ['the only commit of the merged branch', 'Side']
    ])('keeps them after Drop of %s', async (_which, dropped) => {
        repository.git('reset', '-q', '--hard', repository.hashOfSubject('First'))
        repository.commitFile('D', 'one\n', 'Base')
        repository.git('switch', '-q', '-c', 'dropping')
        repository.commitFile('E', 'one\n', 'Side')
        repository.git('switch', '-q', 'main')
        repository.commitFile('F', 'F\n', 'Main')
        repository.git('merge', '-q', '--no-ff', '--no-commit', 'dropping')
        repository.writeFile('HAND', 'hand\n')
        repository.git('add', 'HAND')
        repository.git('commit', '-qm', 'Merge 3')
        const file = dropped === 'Base' ? 'D' : 'E'
        repository.commitFile(file, 'two\n', 'Later')

        const result = await dropCommit(inRepository(), {
            commitHash: repository.hashOfSubject(dropped),
            headHash: repository.hashOf('HEAD'),
            movesOtherBranches: false
        })
        expect(result).toMatchObject({ isStopped: true, hasConflicts: true })
        repository.writeFile(file, 'two\n')
        repository.git('add', file)
        repository.git('-c', 'core.editor=true', 'rebase', '--continue')

        expect(repository.git('show', 'HEAD:HAND')).toBe('hand\n')
        expect(repository.subjects()).toContain('Merge 3')
        expect(message('HEAD~1')).toBe('Merge 3')
    })
})
