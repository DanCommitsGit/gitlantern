import { describe, expect, it } from 'vitest'
import { tenLines, type RebaseTestRepository, type TestLine } from './test-rebase-repository'
import { setUpRebaseList } from './test-run-rebase-list'

describe.each(['installed', 'included'])('running a rebase list with the %s git', (source) => {
    let repository: RebaseTestRepository
    const { runClean, runWithGit, files, message, parentSubjects } = setUpRebaseList(
        source,
        () => repository,
        (created) => (repository = created)
    )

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
        repository.git('-c', 'core.editor=true', 'rebase', '--continue')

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
        repository.git('-c', 'core.editor=true', 'rebase', '--continue')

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
        repository.git('-c', 'core.editor=true', 'rebase', '--continue')

        expect(message('HEAD~1')).toBe('Merge\n\nEmpty')
    })
})
