import { describe, expect, it } from 'vitest'
import { tenLines, type RebaseTestRepository, type TestLine } from './git/test-rebase-repository'
import { commitRequest } from './git/test-repository'
import type { RepositorySession } from './repository-session'
import { setUpRebaseListSession } from './test-rebase-list-session'

describe('an interactive rebase in a session', () => {
    let repository: RebaseTestRepository
    let session: RepositorySession
    const { run, messages, resolveAndContinue, expectFinished } = setUpRebaseListSession(
        () => ({ repository, session }),
        (createdRepository, openedSession) => {
            repository = createdRepository
            session = openedSession
        }
    )

    // git's rebase, which the edit line needs, stops again at a merge that was resolved by hand.
    it('previews and commits the merge message after a conflict in a merge', async () => {
        repository.git('switch', '-q', '-c', 'side', 'HEAD~3')
        repository.commitFile('notes.txt', tenLines({ 5: 'side' }), 'Side')
        repository.git('switch', '-q', 'main')
        expect(() => repository.git('merge', '-q', 'side')).toThrow()
        repository.writeFile('notes.txt', tenLines({ 5: 'by hand' }))
        repository.git('commit', '-qam', '# Merge')
        const lines: TestLine[] = [
            ['edit', 'X'],
            ['reword', 'Y', 'New Y'],
            ['pick', 'Other'],
            ['merge', '# Merge']
        ]

        expect(await session.readRebasePreview(repository.request(lines))).toMatchObject({
            conflict: { commitHash: repository.hashOf('HEAD'), paths: ['notes.txt'] }
        })
        await run(lines)
        await session.continueOperation('', '')
        while ((await session.readStatus()).operation !== null) {
            await resolveAndContinue(tenLines({ 5: 'resolved' }))
        }

        expect(messages()[0]).toBe('# Merge')
        await expectFinished()
    })

    it('amends and continues at an edit stop, with later messages kept', async () => {
        await run([
            ['edit', 'X'],
            ['pick', 'Y'],
            ['reword', 'Other', '# New Other']
        ])
        repository.writeFile('added.txt', 'added\n')
        repository.git('add', 'added.txt')

        await session.amendAndContinue({ ...commitRequest('# X amended', ''), amend: true })

        expect(messages()).toEqual(['# New Other', 'Y', '# X amended', 'First', ''])
        await expectFinished()
    })

    it('continues at an edit stop with staged changes, adding nothing to the message', async () => {
        await run([['edit', 'Other']])
        repository.writeFile('added.txt', 'added\n')
        repository.git('add', 'added.txt')

        await session.continueOperation('', '')

        expect(messages()[0]).toBe('Other')
        await expectFinished()
    })

    it('splits the commit at an edit stop', async () => {
        await run([
            ['edit', 'X'],
            ['pick', 'Y'],
            ['reword', 'Other', 'New Other']
        ])

        expect(await session.splitCommit()).toMatchObject({ exitCode: 0 })
        repository.git('commit', '-qam', 'X again')
        await session.continueOperation('', '')

        expect(messages()).toEqual(['New Other', 'Y', 'X again', 'First', ''])
    })

    // Older git won't amend a commit that changes nothing, so it stops there. Newer git rewords the commit and goes on.
    const buttons: [string, string | null, string][] = [
        ['Continue', null, 'New empty'],
        ['Amend and continue with the message left alone', 'Empty', 'New empty'],
        ['Amend and continue with a typed message', 'Typed', 'Typed']
    ]

    it.for(buttons)('rewords an empty commit through %s', async ([, formMessage, committed], { skip }) => {
        repository.git('commit', '-q', '--allow-empty', '-m', 'Empty')
        await run([
            ['edit', 'X'],
            ['pick', 'Y'],
            ['pick', 'Other'],
            ['reword', 'Empty', 'New empty']
        ])
        await session.continueOperation('', '')

        if ((await session.readStatus()).operation === null) {
            expect(messages()[0]).toBe('New empty')
            await expectFinished()
            // With no stop at the empty commit, there is no message form.
            if (formMessage !== null) skip()
            return
        }
        if (formMessage === null) await session.continueOperation('', '')
        else {
            await session.amendAndContinue({
                ...commitRequest(formMessage, ''),
                amend: true,
                keepMessage: formMessage === 'Empty'
            })
        }

        expect(messages()[0]).toBe(committed)
        await expectFinished()
    })

    // The list drops Y, so the change made by hand in the merge conflicts with what is under it.
    const merges: [string, TestLine, string][] = [
        ['its own message', ['pick', 'After'], '# Merge'],
        ['a commit squashed into it', ['squash', 'After'], '# Merge\n\nAfter']
    ]

    // The list drops Y, so the change made by hand in the merge conflicts with what is under it.
    it.each(merges)('continues at the hand changes of a merge with %s', async (_which, last, committed) => {
        repository.git('switch', '-q', '-c', 'side', 'HEAD~3')
        repository.commitFile('side.txt', 'side\n', 'Side')
        repository.git('switch', '-q', 'main')
        repository.git('merge', '-q', '--no-ff', '--no-commit', 'side')
        repository.writeFile('notes.txt', tenLines({ 5: 'by hand' }))
        repository.git('add', 'notes.txt')
        repository.git('commit', '-qm', '# Merge')
        repository.commitFile('after.txt', 'after\n', 'After')
        await run([['edit', 'X'], ['drop', 'Y'], ['pick', 'Other'], ['merge', '# Merge'], last])
        await session.continueOperation('', '')

        const operation = (await session.readStatus()).operation!
        expect(operation.stoppedAt!.summary).toBe('# Merge')
        await resolveAndContinue(tenLines({ 5: 'resolved' }))

        expect(messages()).toContain(committed)
        expect(messages().join('\n')).not.toContain('This is a combination')
        await expectFinished()
    })

    it('leaves hand changes out of the count of commits left', async () => {
        repository.git('switch', '-q', '-c', 'side', 'HEAD~1')
        repository.commitFile('side.txt', 'side\n', 'Side')
        repository.git('switch', '-q', 'main')
        repository.git('merge', '-q', '--no-ff', '--no-commit', 'side')
        repository.writeFile('hand.txt', 'hand\n')
        repository.git('add', 'hand.txt')
        repository.git('commit', '-qm', 'Merge')

        await run([
            ['pick', 'X'],
            ['pick', 'Y'],
            ['edit', 'Other'],
            ['merge', 'Merge']
        ])
        await session.abortOperation()
        await run([
            ['edit', 'X'],
            ['pick', 'Y'],
            ['pick', 'Other'],
            ['merge', 'Merge']
        ])

        // Y, Other, Side and the merge.
        expect((await session.readStatus()).operation!.commitsLeft).toBe(4)
    })

    it('ends with an empty commit when Continue is used at a squash that cancels out', async () => {
        repository.commitFile('gone.txt', 'gone\n', 'Add')
        repository.git('rm', '-q', 'gone.txt')
        repository.git('commit', '-qm', 'Remove')
        await run([
            ['edit', 'X'],
            ['pick', 'Y'],
            ['pick', 'Other'],
            ['pick', 'Add'],
            ['fixup', 'Remove']
        ])
        await session.continueOperation('', '')
        const { operation } = await session.readStatus()
        expect(operation).toMatchObject({ canSkip: true, message: { summary: 'Add' } })

        await session.continueOperation(operation!.message.summary, operation!.message.description)

        expect(messages()[0]).toBe('Add')
        expect(repository.git('rev-parse', 'HEAD^{tree}')).toBe(repository.git('rev-parse', 'HEAD~1^{tree}'))
        await expectFinished()
    })
})
