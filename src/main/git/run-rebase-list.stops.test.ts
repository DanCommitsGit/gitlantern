import { describe, expect, it } from 'vitest'
import { readRebasePreview } from './run-rebase-list'
import { tenLines, type RebaseTestRepository, type TestLine } from './test-rebase-repository'
import { setUpRebaseList } from './test-run-rebase-list'

describe.each(['installed', 'included'])('running a rebase list with the %s git', (source) => {
    let repository: RebaseTestRepository
    const { inRepository, run, runClean, runWithGit, files } = setUpRebaseList(
        source,
        () => repository,
        (created) => (repository = created)
    )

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
})
