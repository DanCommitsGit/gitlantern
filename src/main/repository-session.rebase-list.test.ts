import { describe, expect, it } from 'vitest'
import { tenLines, type RebaseTestRepository, type TestLine } from './git/test-rebase-repository'
import { commitRequest } from './git/test-repository'
import type { RepositorySession } from './repository-session'
import { setUpRebaseListSession, swapped } from './test-rebase-list-session'

describe('an interactive rebase in a session', () => {
    let repository: RebaseTestRepository
    let session: RepositorySession
    const { openSession, run, messages, waitingMessage, resolveAndContinue, expectFinished } =
        setUpRebaseListSession(
            () => ({ repository, session }),
            (createdRepository, openedSession) => {
                repository = createdRepository
                session = openedSession
            }
        )

    it.each([
        ['in the same session', false],
        ['after the repository was reopened', true]
    ])('commits the waiting message and the later ones %s', async (_when, reopens) => {
        expect(await run(swapped)).toMatchObject({ isStopped: true, hasConflicts: true })
        if (reopens) session = await openSession()
        expect(await waitingMessage()).toBe('# New Y\n\n# body')

        await resolveAndContinue(tenLines({ 5: 'y' }))
        // Y is done, and X conflicts on top of it.
        await resolveAndContinue(tenLines({ 5: 'x' }))

        expect(messages()).toEqual(['# New Other', 'X', '# New Y\n\n# body', 'First', ''])
        await expectFinished()
    })

    it('lets the message typed at a conflict win', async () => {
        await run(swapped)

        await resolveAndContinue(tenLines({ 5: 'y' }), 'Typed\n\n# kept')
        await resolveAndContinue(tenLines({ 5: 'x' }))

        expect(messages()).toEqual(['# New Other', 'X', 'Typed\n\n# kept', 'First', ''])
    })

    it('keeps the later messages when the conflicting commit is skipped', async () => {
        await run(swapped)

        await session.skipOperation()

        expect(messages()).toEqual(['# New Other', 'X', 'First', ''])
        await expectFinished()
    })

    const squashes: [string, TestLine[]][] = [
        [
            'on the commit they fold into',
            [
                ['reword', 'Y', 'Both'],
                ['squash', 'X'],
                ['pick', 'Other']
            ]
        ],
        [
            'on a folded commit',
            [
                ['reword', 'First', 'Both'],
                ['squash', 'Y'],
                ['fixup', 'X'],
                ['pick', 'Other']
            ]
        ]
    ]

    it.each(squashes)("leaves none of git's notes in a squash that conflicts %s", async (_where, lines) => {
        expect(await run(lines)).toMatchObject({ isStopped: true, hasConflicts: true })

        while ((await session.readStatus()).operation !== null) {
            expect(await waitingMessage()).toBe('Both')
            await resolveAndContinue(tenLines({ 5: 'resolved' }))
        }

        expect(messages().join('\n')).not.toContain('#')
        expect(messages()).toContain('Both')
        await expectFinished()
    })

    it('leaves a conflict on a plain commit with its own message', async () => {
        await run([
            ['pick', 'Y'],
            ['pick', 'X'],
            ['pick', 'Other']
        ])

        await resolveAndContinue(tenLines({ 5: 'y' }))
        await resolveAndContinue(tenLines({ 5: 'x' }))

        expect(messages()).toEqual(['Other', 'X', 'Y', 'First', ''])
    })

    it('keeps a new message a hook refused, and commits it when the hook lets it', async () => {
        repository.writeExecutable('.git/hooks/commit-msg', '#!/bin/sh\nexit 1\n')
        await run([
            ['edit', 'X'],
            ['pick', 'Y'],
            ['reword', 'Other', '# New Other']
        ])
        await session.continueOperation('', '')

        expect(await session.continueOperation('', '')).toMatchObject({ record: { exitCode: 1 } })
        expect((await session.readStatus()).operation).not.toBeNull()
        repository.git('config', 'core.hooksPath', 'no-hooks')
        await session.continueOperation('', '')

        expect(messages()).toEqual(['# New Other', 'Y', 'X', 'First', ''])
        await expectFinished()
    })

    const answers: [string, { text: string | null }, string][] = [
        ['Continue', { text: null }, '# New Other'],
        ['Amend and continue with the text left alone', { text: '' }, '# New Other'],
        ['Amend and continue with edited text', { text: 'Edited' }, 'Edited'],
        ['Amend and continue with the old message put back', { text: 'Other' }, 'Other']
    ]

    it.each(answers)(
        'commits what the form shows after a hook refused: %s',
        async (_name, { text }, committed) => {
            repository.writeExecutable('.git/hooks/commit-msg', '#!/bin/sh\nexit 1\n')
            await run([
                ['edit', 'X'],
                ['pick', 'Y'],
                ['reword', 'Other', '# New Other']
            ])
            await session.continueOperation('', '')
            repository.git('config', 'core.hooksPath', 'no-hooks')

            const shown = await session.readLastCommit()
            expect(shown.summary).toBe('# New Other')
            expect((await session.readStatus()).operation!.pause!.headMessage.summary).toBe('# New Other')
            if (text === null) await session.continueOperation('', '')
            else {
                await session.amendAndContinue({
                    ...commitRequest(text || shown.summary, ''),
                    amend: true,
                    keepMessage: text === ''
                })
            }

            expect(messages()[0]).toBe(committed)
            await expectFinished()
        }
    )
})
