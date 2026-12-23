import { describe, expect, it } from 'vitest'
import { readRebaseList } from './read-rebase-list'
import { runRebaseList } from './run-rebase-list'
import { tenLines, type RebaseTestRepository } from './test-rebase-repository'
import { setUpRebaseList } from './test-run-rebase-list'
import { createOntoRuns, onto } from './test-run-rebase-list-onto'

describe.each(['installed', 'included'])('running a rebase list with the %s git', (source) => {
    let repository: RebaseTestRepository
    const { inRepository, parentSubjects } = setUpRebaseList(
        source,
        () => repository,
        (created) => (repository = created)
    )

    describe('onto another branch', () => {
        const { ontoRequest, runBothWays } = createOntoRuns(() => repository, inRepository)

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
