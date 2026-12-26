import { rmSync } from 'node:fs'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { OperationKind } from '../shared/repository-types'
import type { GitSource } from '../shared/settings'
import { createMemoryAppDataStore } from './app-data-store'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'
import { sedTodoEditor } from './git/test-todo-editor'

const TITLE = '#12 Fix login'
const BODY = '# Heading\ntext'

describe('a stop at a message with lines starting with "#"', () => {
    let repository: TestRepository
    let session: RepositorySession

    async function openSession(gitSource: GitSource): Promise<void> {
        session = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource }),
            undefined,
            async (path) => rmSync(path)
        )
        await session.checkGit()
        await session.open(repository.path)
    }

    function commitFile(path: string, contents: string, message: string): void {
        repository.writeFile(path, contents)
        repository.git('add', path)
        repository.git('commit', '-q', '--cleanup=whitespace', '-m', message)
    }

    function messageOf(revision: string): string {
        return repository.git('log', '-1', '--format=%B', revision).trim()
    }

    function runExpectingStop(...gitArguments: string[]): void {
        expect(() => repository.git('-c', 'core.editor=true', ...gitArguments)).toThrow()
    }

    function rebaseWith(todoScript: string, ...rebaseArguments: string[]): void {
        process.env['GIT_SEQUENCE_EDITOR'] = sedTodoEditor(repository.path, todoScript)
        try {
            repository.git('-c', 'core.editor=true', 'rebase', '-i', ...rebaseArguments)
        } catch {
            // Stopped partway.
        } finally {
            delete process.env['GIT_SEQUENCE_EDITOR']
        }
    }

    // Continues with what the form shows, after resolving f.txt.
    async function resolveAndContinue(): Promise<void> {
        const { summary, description } = (await session.readStatus()).operation!.message
        repository.writeFile('f.txt', 'resolved\n')
        repository.git('add', 'f.txt')
        const { record } = await session.continueOperation(summary, description)
        expect(record).toMatchObject({ exitCode: 0 })
    }

    async function expectForm(kind: OperationKind, summary: string, description: string): Promise<void> {
        expect((await session.readStatus()).operation).toMatchObject({
            kind,
            message: { summary, description }
        })
    }

    // main and feature both change f.txt, and feature's commit has the message.
    function makeBranches(message: string): void {
        commitFile('f.txt', 'start\n', 'Start')
        repository.git('switch', '-q', '-c', 'feature')
        commitFile('f.txt', 'feature\n', message)
        repository.git('switch', '-q', 'main')
        commitFile('f.txt', 'main\n', 'Change on main')
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(async () => {
        repository = createTestRepository()
        repository.git('config', 'core.autocrlf', 'false')
        await openSession('installed')
    })

    afterEach(() => {
        repository.remove()
    })

    it.each(['rebase', 'cherry-pick'] as const)('commits it whole after a %s', async (command) => {
        makeBranches(`${TITLE}\n\n${BODY}`)
        if (command === 'rebase') {
            repository.git('switch', '-q', 'feature')
            runExpectingStop('rebase', 'main')
        } else runExpectingStop('cherry-pick', 'feature')

        await expectForm(command, TITLE, BODY)
        await resolveAndContinue()

        expect((await session.readStatus()).operation).toBeNull()
        expect(messageOf('HEAD')).toBe(`${TITLE}\n\n${BODY}`)
    })

    it('commits it whole after Drop', async () => {
        commitFile('f.txt', 'start\n', 'Start')
        commitFile('f.txt', 'dropped\n', 'Dropped')
        commitFile('f.txt', 'kept\n', `${TITLE}\n\n${BODY}`)

        await session.dropCommit({
            commitHash: repository.git('rev-parse', 'HEAD~1').trim(),
            headHash: repository.git('rev-parse', 'HEAD').trim(),
            movesOtherBranches: false
        })

        await expectForm('rebase', TITLE, BODY)
        await resolveAndContinue()
        expect(messageOf('HEAD')).toBe(`${TITLE}\n\n${BODY}`)
    })

    it('commits both cherry-picked messages whole', async () => {
        commitFile('f.txt', 'start\n', 'Start')
        repository.git('switch', '-q', '-c', 'feature')
        commitFile('f.txt', 'feature\n', `${TITLE}\n\n${BODY}`)
        commitFile('g.txt', 'g\n', '#13 Add g\n\n# More')
        repository.git('switch', '-q', 'main')
        commitFile('f.txt', 'main\n', 'Change on main')
        runExpectingStop('cherry-pick', 'main..feature')

        await expectForm('cherry-pick', TITLE, BODY)
        await resolveAndContinue()

        expect(messageOf('HEAD~1')).toBe(`${TITLE}\n\n${BODY}`)
        expect(messageOf('HEAD')).toBe('#13 Add g\n\n# More')
    })

    it('commits a revert whole', async () => {
        commitFile('f.txt', 'start\n', 'Start')
        commitFile('f.txt', 'changed\n', `${TITLE}`)
        commitFile('f.txt', 'later\n', 'Later')
        runExpectingStop('revert', '--no-edit', 'HEAD~1')
        const { message } = (await session.readStatus()).operation!
        expect(message.summary).toBe(`Revert "${TITLE}"`)
        expect(message.description).toMatch(/^This reverts commit \w+\.$/)
        repository.writeFile('f.txt', 'resolved\n')
        repository.git('add', 'f.txt')

        await session.continueOperation(TITLE, BODY)

        expect(messageOf('HEAD')).toBe(`${TITLE}\n\n${BODY}`)
    })

    it('commits a merge whole', async () => {
        makeBranches('Change on feature')
        runExpectingStop('merge', '-m', `${TITLE}\n\n${BODY}`, '--cleanup=whitespace', 'feature')

        await expectForm('merge', TITLE, BODY)
        await resolveAndContinue()

        expect(messageOf('HEAD')).toBe(`${TITLE}\n\n${BODY}`)
    })

    it('keeps the title of a commit edited at a pause of a terminal rebase', async () => {
        commitFile('f.txt', 'start\n', 'Start')
        commitFile('a.txt', 'a\n', `${TITLE}\n\n- one\n- two`)
        rebaseWith('1s/^pick/edit/', 'HEAD~1')
        repository.writeFile('a.txt', 'edited\n')
        repository.git('add', 'a.txt')

        const { record } = await session.continueOperation('', '')

        expect(record).toMatchObject({ exitCode: 0 })
        expect(messageOf('HEAD')).toBe(`${TITLE}\n\n- one\n- two`)
    })

    it.each(['installed', 'included'] as const)(
        "keeps git's usual message for a squash after a stop, with %s git",
        async (gitSource) => {
            await openSession(gitSource)
            commitFile('f.txt', 'start\n', 'Start')
            commitFile('a.txt', 'a\n', 'Add a')
            commitFile('b.txt', 'b\n', 'Add b')
            rebaseWith('1s/^pick/edit/;2s/^pick/squash/', 'HEAD~2')

            const { record } = await session.continueOperation('', '')

            expect(record).toMatchObject({ exitCode: 0 })
            expect(messageOf('HEAD')).toBe('Add a\n\nAdd b')
        }
    )

    it('commits it whole after Drop when a later merge conflicts', async () => {
        commitFile('f.txt', 'start\n', 'Start')
        repository.git('switch', '-q', '-c', 'side')
        commitFile('f.txt', 'side\n', 'Side')
        repository.git('switch', '-q', 'main')
        commitFile('f.txt', 'main\n', 'Change on main')
        // main now matches side, so the merge is clean until this commit is dropped.
        commitFile('f.txt', 'side\n', 'Dropped')
        repository.git('merge', '-q', '--no-ff', '--cleanup=whitespace', '-m', '#12 Merge side', 'side')

        await session.dropCommit({
            commitHash: repository.git('rev-parse', 'HEAD~1').trim(),
            headHash: repository.git('rev-parse', 'HEAD').trim(),
            movesOtherBranches: false
        })

        await expectForm('rebase', '#12 Merge side', '')
        await resolveAndContinue()
        expect(messageOf('HEAD')).toBe('#12 Merge side')
    })
})
