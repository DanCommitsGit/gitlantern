import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GitQuestion, NewGitQuestion } from '../../shared/git-questions'
import { Asker, type AskUser } from '../git-questions/asker'
import { writeAskpassScript } from '../git-questions/askpass-script'
import { QuestionServer } from '../git-questions/question-server'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from '../git/test-repository'
import { enter, openTypedSession, typeCommand, untilOver, type TypedSession } from '../test-typed-session'

type EditQuestion = Extract<GitQuestion, { kind: 'edit-file' }>

describe('editing a file for a typed command', () => {
    const questionServer = new QuestionServer()
    let scriptFolder: string
    let scriptPath: string
    let repository: TestRepository
    let typed: TypedSession
    let asked: EditQuestion[]
    // The new text, or null to cancel.
    let editText: (question: EditQuestion) => string | null

    const askUser: AskUser = async (question: NewGitQuestion) => {
        const edit = question as EditQuestion
        asked.push(edit)
        const text = editText(edit)
        return text === null ? null : { username: '', secret: '', text }
    }

    const subject = (): string => repository.git('log', '-1', '--format=%B').trim()

    beforeAll(async () => {
        isolateGitEnvironment()
        // A folder with a quote and a space in its name, as a user's folder can have.
        scriptFolder = realpathSync.native(mkdtempSync(join(tmpdir(), "gitlantern o'brien edit ")))
        scriptPath = await writeAskpassScript(scriptFolder)
    })

    afterAll(async () => {
        await questionServer.close()
        rmSync(scriptFolder, { recursive: true, force: true, maxRetries: 5 })
    })

    beforeEach(async () => {
        asked = []
        repository = createTestRepository()
        repository.writeFile('notes.txt', 'start\n')
        repository.git('add', '.')
        repository.git('commit', '-qm', 'Start')
        typed = await openTypedSession(repository, {
            createAsker: () =>
                new Asker({ server: questionServer, scriptPath: async () => scriptPath, askUser })
        })
    })

    afterEach(async () => {
        vi.unstubAllEnvs()
        await typed.session.dispose()
        repository.remove()
    })

    it("asks for a commit message without git's comments", async () => {
        repository.git('config', 'core.commentChar', ';')
        editText = () => '# Heading\n\nBody'

        expect((await typeCommand(typed.session, 'git commit --allow-empty')).exitCode).toBe(0)
        expect(asked).toMatchObject([{ purpose: 'commit-message', fileName: 'COMMIT_EDITMSG', text: '' }])
        expect(subject()).toBe('# Heading\n\nBody')
    })

    it('waits for a message with no time limit', async () => {
        vi.useFakeTimers({
            shouldAdvanceTime: true,
            toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval']
        })
        try {
            let waited = Promise.resolve<unknown>(undefined)
            editText = () => 'Slow'
            await typed.session.dispose()
            typed = await openTypedSession(repository, {
                createAsker: () =>
                    new Asker({
                        server: questionServer,
                        scriptPath: async () => scriptPath,
                        askUser: async (question, signal) => {
                            waited = vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000)
                            await waited
                            return askUser(question, signal)
                        }
                    })
            })

            const state = await typeCommand(typed.session, 'git commit --allow-empty')

            expect(state).toMatchObject({ exitCode: 0, wasStopped: false })
            expect(subject()).toBe('Slow')
        } finally {
            vi.useRealTimers()
        }
    })

    it("shows the message of an amend, and leaves git's diff out with commit -v", async () => {
        editText = (question) => `${question.text} again`

        await typeCommand(typed.session, 'git commit --amend -v')

        expect(asked[0].text).toBe('Start')
        expect(subject()).toBe('Start again')
    })

    it('makes git stop on Cancel', async () => {
        editText = () => null
        const state = await typeCommand(typed.session, 'git commit --allow-empty')

        expect(state.exitCode).not.toBe(0)
        expect(state.output).toContain('editor')
        expect(subject()).toBe('Start')
    })

    it('asks for the rebase list with its comments', async () => {
        repository.git('commit', '-q', '--allow-empty', '-m', 'Two')
        editText = (question) => question.text.replace(/^pick/, 'drop')

        const state = await typeCommand(typed.session, 'git rebase -i --keep-empty HEAD~1')

        expect(state.exitCode, state.output).toBe(0)
        expect(asked[0].purpose).toBe('rebase-list')
        expect(asked[0].text).toContain('# Commands:')
        expect(subject()).toBe('Start')
    })

    it('asks for a hunk of a CRLF file and keeps the line ends', async () => {
        repository.writeFile('windows.txt', 'one\r\ntwo\r\n')
        repository.git('add', '.')
        repository.git('commit', '-qm', 'Windows')
        repository.writeFile('windows.txt', 'one\r\nchanged\r\n')
        editText = (question) => question.text.replace('+changed', '+edited')

        await enter(typed.session, 'git add -p')
        const answer = async (line: string): Promise<void> => {
            const { typedCommands } = typed.session
            await expect.poll(() => typedCommands.readState()!.waitsFor, { timeout: 15_000 }).toBe('answer')
            typedCommands.answer(typedCommands.readState()!.id, line)
        }
        await answer('e')
        await untilOver(typed.session)

        expect(asked[0].purpose).toBe('hunk')
        expect(repository.git('show', ':windows.txt')).toBe('one\r\nedited\r\n')
    })

    it('edits the repository config, and the global config', async () => {
        const globalFile = join(scriptFolder, 'global.config')
        writeFileSync(globalFile, '[user]\r\n\tname = Someone\r\n')
        editText = (question) => `${question.text}[test]\n\tadded = yes\n`

        await typeCommand(typed.session, 'git config -e')
        expect(repository.git('config', 'test.added').trim()).toBe('yes')

        vi.stubEnv('GIT_CONFIG_GLOBAL', globalFile)
        await typeCommand(typed.session, 'git config --global -e')
        expect(readFileSync(globalFile, 'utf8')).toBe(
            '[user]\r\n\tname = Someone\r\n[test]\r\n\tadded = yes\r\n'
        )
        expect(asked[1]).toMatchObject({ purpose: 'other', fileName: 'global.config' })
    })

    it('refuses a file outside the git folder', async () => {
        const outside = join(scriptFolder, 'outside.config')
        writeFileSync(outside, '')
        editText = () => 'changed'

        const state = await typeCommand(typed.session, `git config -f "${outside.replaceAll('\\', '/')}" -e`)

        expect(asked).toEqual([])
        expect(state.output).toContain('editor')
        expect(readFileSync(outside, 'utf8')).toBe('')
    })

    it('finishes a merge with merge --continue, which Undo takes back', async () => {
        repository.git('switch', '-qc', 'fix')
        repository.writeFile('notes.txt', 'fix\n')
        repository.git('commit', '-qam', 'Fix')
        repository.git('switch', '-q', 'main')
        repository.writeFile('notes.txt', 'main\n')
        repository.git('commit', '-qam', 'Main')
        const head = repository.git('rev-parse', 'HEAD')
        editText = (question) => question.text

        expect((await typeCommand(typed.session, 'git merge fix')).exitCode).not.toBe(0)
        repository.writeFile('notes.txt', 'both\n')
        repository.git('add', '.')
        const state = await typeCommand(typed.session, 'git merge --continue')
        expect(state.exitCode, state.output).toBe(0)

        expect((await typed.session.readUndoState()).undo?.label).toBe('git merge fix')
        expect((await typed.session.undo('undo')).kind).toBe('done')
        expect(repository.git('rev-parse', 'HEAD')).toBe(head)
    })

    it('withdraws the question when the command is stopped', async () => {
        const { promise, resolve } = Promise.withResolvers<AbortSignal>()
        await typed.session.dispose()
        typed = await openTypedSession(repository, {
            createAsker: () =>
                new Asker({
                    server: questionServer,
                    scriptPath: async () => scriptPath,
                    askUser: (_question, signal) => {
                        resolve(signal)
                        return new Promise((answer) => signal.addEventListener('abort', () => answer(null)))
                    }
                })
        })
        await enter(typed.session, 'git commit --allow-empty')
        const signal = await promise

        typed.session.typedCommands.stop(typed.session.typedCommands.readState()!.id)

        expect(await untilOver(typed.session)).toMatchObject({ wasStopped: true })
        await expect.poll(() => signal.aborted).toBe(true)
        expect(subject()).toBe('Start')
    })
})
