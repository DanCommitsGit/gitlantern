import { describe, expect, it } from 'vitest'
import type { RebaseResult } from '../shared/rebase-list'
import { tenLines, type RebaseTestRepository } from './git/test-rebase-repository'
import type { RepositorySession } from './repository-session'
import { setUpRebaseListSession, swapped } from './test-rebase-list-session'

describe('an interactive rebase in a session', () => {
    let repository: RebaseTestRepository
    let session: RepositorySession
    const { openSession, run, messages, resolveAndContinue, expectFinished } = setUpRebaseListSession(
        () => ({ repository, session }),
        (createdRepository, openedSession) => {
            repository = createdRepository
            session = openedSession
        }
    )

    it('is one Undo step through its stops, and moves other branches back', async () => {
        repository.git('branch', 'at-y', 'HEAD~1')
        const before = repository.git('for-each-ref', 'refs/heads')

        await run(swapped, true)
        await resolveAndContinue(tenLines({ 5: 'y' }))
        await resolveAndContinue(tenLines({ 5: 'x' }))
        const after = repository.git('for-each-ref', 'refs/heads')

        expect(await session.undo('undo')).toMatchObject({ kind: 'done', label: 'interactive rebase' })
        expect(repository.git('for-each-ref', 'refs/heads')).toBe(before)
        expect(await session.undo('redo')).toMatchObject({ kind: 'done' })
        expect(repository.git('for-each-ref', 'refs/heads')).toBe(after)
    })

    it('can be undone when it needed no rebase', async () => {
        const headHash = repository.hashOf('HEAD')

        await run([['reword', 'Other', 'New']])
        await session.undo('undo')

        expect(repository.hashOf('HEAD')).toBe(headHash)
    })

    it('stages changes again when it finishes after stops', async () => {
        repository.writeFile('other.txt', 'staged\n')
        repository.git('add', 'other.txt')

        await run(swapped)
        await resolveAndContinue(tenLines({ 5: 'y' }))
        await resolveAndContinue(tenLines({ 5: 'x' }))

        expect(repository.git('status', '--porcelain')).toBe('M  other.txt\n')
    })

    it('deletes the messages of an aborted rebase', async () => {
        await run(swapped)

        await session.abortOperation()

        await expectFinished()
        expect(messages()).toEqual(['Other', 'Y', 'X', 'First', ''])
    })

    it('names both branches when a rebase onto another branch stops, and finishes and undoes it', async () => {
        repository.git('switch', '-q', '-c', 'feature', 'main~3')
        repository.commitFile('notes.txt', tenLines({ 5: 'feature' }), 'F')
        session = await openSession()
        const list = await session.readRebaseList({
            onto: { kind: 'branch', name: 'main' } as const,
            keepsMerges: null
        })
        const headHash = list.headHash

        function start(): Promise<RebaseResult> {
            return session.runRebaseList({
                headHash,
                baseHash: list.baseHash,
                onto: list.onto,
                keepsMerges: list.keepsMerges,
                movesOtherBranches: false,
                lines: [{ kind: 'commit', action: 'pick', commitHash: headHash, message: null }]
            })
        }

        await start()
        await session.abortOperation()
        await expectFinished()
        expect(repository.hashOf('feature')).toBe(headHash)
        await start()
        await session.skipOperation()
        await expectFinished()
        expect(repository.hashOf('feature')).toBe(repository.hashOf('main'))
        repository.git('reset', '-q', '--hard', headHash)

        const result = await start()

        expect(result).toMatchObject({ isStopped: true, hasConflicts: true })
        const { operation } = await session.readStatus()
        expect(operation).toMatchObject({ oursName: 'main', theirsName: 'feature' })
        expect(operation!.inPlace).toBeUndefined()
        await resolveAndContinue(tenLines({ 5: 'both' }))
        await expectFinished()
        expect(messages().slice(0, 2)).toEqual(['F', 'Other'])
        expect(await session.undo('undo')).toMatchObject({ kind: 'done' })
        expect(repository.hashOf('HEAD')).toBe(headHash)
    })

    it.each([
        ['a tag beside a branch at its commit', { kind: 'tag', name: 'v1' }, 'v1'],
        ['a commit the branch already has', { kind: 'commit', name: '' }, '']
    ] as const)('names the picked place when a rebase onto %s stops', async (_what, picked, name) => {
        const commitHash = repository.hashOf('HEAD~3')
        repository.git('tag', 'v1', commitHash)
        repository.git('branch', 'beside', commitHash)
        const onto = { kind: picked.kind, name: picked.name || commitHash }
        const list = await session.readRebaseList({ onto, keepsMerges: null })
        const hashes = list.rows.map((row) => row.hash)

        const result = await session.runRebaseList({
            headHash: list.headHash,
            baseHash: list.baseHash,
            onto: list.onto,
            keepsMerges: list.keepsMerges,
            movesOtherBranches: false,
            // Y ahead of X conflicts.
            lines: [hashes[1], hashes[2], hashes[0]].map((hash) => ({
                kind: 'commit',
                action: 'pick',
                commitHash: hash,
                message: null
            }))
        })

        expect(result).toMatchObject({ isStopped: true, hasConflicts: true })
        const { operation } = await session.readStatus()
        expect(operation?.oursName).toBe(name || commitHash.slice(0, 7))
        expect(operation?.inPlace).toBeUndefined()
    })

    it.each(['Continue', 'Abort'])(
        'stages what was staged again after %s of a rebase onto a picked place',
        async (finish) => {
            repository.git('switch', '-q', '-c', 'feature', 'main~3')
            repository.writeFile('kept.txt', 'kept\n')
            repository.writeFile('staged.txt', 'staged\n')
            repository.git('add', 'kept.txt', 'staged.txt')
            repository.commitFile('notes.txt', tenLines({ 5: 'feature' }), 'F')
            repository.writeFile('kept.txt', 'unstaged\n')
            // A change to a tracked file, as git stages a new file again by itself.
            repository.writeFile('staged.txt', 'changed\n')
            repository.git('add', 'staged.txt')
            const list = await session.readRebaseList({
                onto: { kind: 'branch', name: 'main' },
                keepsMerges: null
            })
            const result = await session.runRebaseList({
                headHash: list.headHash,
                baseHash: list.baseHash,
                onto: list.onto,
                keepsMerges: list.keepsMerges,
                movesOtherBranches: false,
                lines: [{ kind: 'commit', action: 'pick', commitHash: list.headHash, message: null }]
            })
            expect(result).toMatchObject({ isStopped: true, hasConflicts: true })

            if (finish === 'Abort') await session.abortOperation()
            else await resolveAndContinue(tenLines({ 5: 'both' }))

            await expectFinished()
            const { staged, unstaged } = await session.readStatus()
            expect(staged.map((change) => change.path)).toEqual(['staged.txt'])
            expect(unstaged.map((change) => change.path)).toEqual(['kept.txt'])
        }
    )
})
