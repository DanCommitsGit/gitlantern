import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NewGitQuestion } from '../../shared/git-questions'
import { Asker, type AskUser } from '../git-questions/asker'
import { writeAskpassScript } from '../git-questions/askpass-script'
import { QuestionServer } from '../git-questions/question-server'
import { startTestGitServer, type TestGitServer } from '../git-questions/test-git-server'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from '../git/test-repository'
import { openTypedSession, typeCommand, type TypedSession } from '../test-typed-session'

const USERNAME = 'me'
const PASSWORD = 'open sesame'

describe('signing in for a typed command', () => {
    const questionServer = new QuestionServer()
    let scriptFolder: string
    let scriptPath: string
    let projectRoot: TestRepository
    let repository: TestRepository
    let gitServer: TestGitServer
    let typed: TypedSession
    let asked: NewGitQuestion[]

    const askUser: AskUser = async (question) => {
        asked.push(question)
        return { username: USERNAME, secret: PASSWORD }
    }

    beforeAll(async () => {
        isolateGitEnvironment()
        scriptFolder = realpathSync.native(mkdtempSync(join(tmpdir(), 'gitlantern-ask-')))
        scriptPath = await writeAskpassScript(scriptFolder)
    })

    afterAll(async () => {
        await questionServer.close()
        rmSync(scriptFolder, { recursive: true, force: true, maxRetries: 5 })
    })

    beforeEach(async () => {
        // No credential helper is ever called.
        vi.stubEnv('GIT_CONFIG_COUNT', '1')
        vi.stubEnv('GIT_CONFIG_KEY_0', 'credential.helper')
        vi.stubEnv('GIT_CONFIG_VALUE_0', '')
        asked = []
        projectRoot = createTestRepository()
        projectRoot.git('init', '-q', '--bare', '-b', 'main', 'remote.git')
        repository = createTestRepository()
        repository.git('commit', '-q', '--allow-empty', '-m', 'Start')
        repository.git('push', '-q', join(projectRoot.path, 'remote.git'), 'main')
        gitServer = await startTestGitServer(projectRoot.path, USERNAME, PASSWORD)
        repository.git('remote', 'add', 'origin', `${gitServer.address}/remote.git`)
        repository.git('config', 'branch.main.remote', 'origin')
        repository.git('config', 'branch.main.merge', 'refs/heads/main')
        repository.git('commit', '-q', '--allow-empty', '-m', 'Two')
        repository.git('tag', 'v1')
        repository.git('push', '-q', join(projectRoot.path, 'remote.git'), 'v1')
        typed = await openTypedSession(repository, {
            createAsker: () =>
                new Asker({ server: questionServer, scriptPath: async () => scriptPath, askUser })
        })
    })

    afterEach(async () => {
        vi.unstubAllEnvs()
        await typed.session.dispose()
        gitServer.close()
        repository.remove()
        projectRoot.remove()
    })

    it('withdraws the sign-in question of a cancelled check', async () => {
        const { promise: asking, resolve } = Promise.withResolvers<AbortSignal>()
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
        const pending = typed.session.typedCommands.run('git push --force', {
            confirmedQuestions: [],
            trustedFolders: []
        })
        const signal = await asking

        typed.session.typedCommands.cancelCheck()

        expect(await pending).toEqual({ kind: 'cancelled' })
        await expect.poll(() => signal.aborted).toBe(true)
        await typeCommand(typed.session, 'git status')
    })

    it('asks once for a push, reads the remote tags and keeps the password out of everything', async () => {
        const state = await typeCommand(typed.session, 'git push')

        expect(state.exitCode, state.output).toBe(0)
        expect(asked).toHaveLength(1)
        expect((await typed.session.readTags()).remoteTags).toEqual({ remote: 'origin', names: ['v1'] })
        expect(
            JSON.stringify([typed.records, typed.states, typed.store.get('recentTypedCommands')])
        ).not.toContain(PASSWORD)
    })

    it('asks once for the push check and the push it confirms', async () => {
        // The remote's commit is replaced here, so the push has something to overwrite.
        repository.git('reset', '-q', '--hard', 'HEAD~1')
        repository.git('commit', '-q', '--amend', '--allow-empty', '-m', 'Other')

        const state = await typeCommand(typed.session, 'git push --force')

        expect(state.exitCode, state.output).toBe(0)
        expect(asked).toHaveLength(1)
    })

    it('runs nothing when the sign-in for the push check is cancelled', async () => {
        await typed.session.dispose()
        typed = await openTypedSession(repository, {
            createAsker: () =>
                new Asker({
                    server: questionServer,
                    scriptPath: async () => scriptPath,
                    askUser: async () => null
                })
        })

        const result = await typed.session.typedCommands.run('git push --force', {
            confirmedQuestions: [],
            trustedFolders: []
        })

        expect(result).toEqual({ kind: 'cancelled' })
        expect(typed.session.typedCommands.readState()).toBeNull()
    })
})
