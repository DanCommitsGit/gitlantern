import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
    createRebaseTestRepository,
    tenLines,
    type RebaseTestRepository,
    type TestLine
} from './git/test-rebase-repository'
import { commitRequest, isolateGitEnvironment } from './git/test-repository'
import { createMemoryAppDataStore } from './app-data-store'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'
import type { RebaseResult } from '../shared/rebase-list'

describe('an interactive rebase in a session', () => {
    let repository: RebaseTestRepository
    let session: RepositorySession

    async function openSession(): Promise<RepositorySession> {
        const opened = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource: 'installed' })
        )
        await opened.checkGit()
        await opened.open(repository.path)
        return opened
    }

    function run(lines: TestLine[], movesOtherBranches = false): Promise<RebaseResult> {
        return session.runRebaseList(repository.request(lines, movesOtherBranches))
    }

    function messages(): string[] {
        return repository
            .git('log', '--format=%B%x00')
            .split('\0')
            .map((message) => message.trim())
    }

    async function waitingMessage(): Promise<string> {
        const { operation } = await session.readStatus()
        const { summary, description } = operation!.message
        return description === '' ? summary : `${summary}\n\n${description}`
    }

    async function resolveAndContinue(contents: string, message?: string): Promise<void> {
        repository.writeFile('notes.txt', contents)
        repository.git('add', 'notes.txt')
        const [summary, ...description] = (message ?? (await waitingMessage())).split('\n\n')
        await session.continueOperation(summary, description.join('\n\n'))
    }

    async function expectFinished(): Promise<void> {
        expect((await session.readStatus()).operation).toBeNull()
        expect(repository.rebaseFolders()).toEqual([])
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    // X and Y change line 5 of notes.txt one after the other, so swapping them conflicts.
    beforeEach(async () => {
        repository = createRebaseTestRepository()
        repository.commitFile('notes.txt', tenLines(), 'First')
        repository.commitFile('notes.txt', tenLines({ 5: 'x' }), 'X')
        repository.commitFile('notes.txt', tenLines({ 5: 'y' }), 'Y')
        repository.commitFile('other.txt', 'other\n', 'Other')
        session = await openSession()
    })

    afterEach(() => {
        repository.remove()
    })

    const swapped: TestLine[] = [
        ['reword', 'Y', '# New Y\n\n# body'],
        ['pick', 'X'],
        ['reword', 'Other', '# New Other']
    ]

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

    // git won't amend a commit that changes nothing, so it stops there.
    const buttons: [string, string | null, string][] = [
        ['Continue', null, 'New empty'],
        ['Amend and continue with the message left alone', 'Empty', 'New empty'],
        ['Amend and continue with a typed message', 'Typed', 'Typed']
    ]

    it.each(buttons)('rewords an empty commit through %s', async (_button, formMessage, committed) => {
        repository.git('commit', '-q', '--allow-empty', '-m', 'Empty')
        await run([
            ['edit', 'X'],
            ['pick', 'Y'],
            ['pick', 'Other'],
            ['reword', 'Empty', 'New empty']
        ])
        await session.continueOperation('', '')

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
        expect((await session.readStatus()).operation!.pause!.commitsLeft).toBe(4)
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
