import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GitQuestionAnswer, NewGitQuestion } from '../shared/git-questions'
import { isSignInFailure } from '../shared/sign-in-failure'
import { createMemoryAppDataStore } from './app-data-store'
import { Asker, CANCELLED_QUESTION_OUTPUT, type AskUser } from './git-questions/asker'
import { writeAskpassScript } from './git-questions/askpass-script'
import { QuestionServer } from './git-questions/question-server'
import { startTestGitServer, type TestGitServer } from './git-questions/test-git-server'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'

const USERNAME = 'me@example.com'
const PASSWORD = 'pa ss\\wörd'
const SIGN_IN: GitQuestionAnswer = { username: USERNAME, secret: PASSWORD }

describe('questions git asks while it contacts a remote', () => {
    const questionServer = new QuestionServer()
    let scriptFolder: string
    let scriptPath: string
    let projectRoot: TestRepository
    let source: TestRepository
    let gitServer: TestGitServer
    let session: RepositorySession
    let asked: NewGitQuestion[]
    let answerWith: (question: NewGitQuestion) => GitQuestionAnswer | null
    const askUser: AskUser = async (question) => {
        asked.push(question)
        return answerWith(question)
    }

    beforeAll(async () => {
        isolateGitEnvironment()
        scriptFolder = realpathSync.native(mkdtempSync(join(tmpdir(), 'gitlantern ask ünï ')))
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
        answerWith = () => SIGN_IN
        // The served folder holds one bare repository, remote.git.
        projectRoot = createTestRepository()
        projectRoot.git('init', '-q', '--bare', '-b', 'main', 'remote.git')
        source = createTestRepository()
        source.writeFile('first.txt', 'first\n')
        source.git('add', '--', 'first.txt')
        source.git('commit', '-qm', 'Add first.txt')
        source.git('push', '-q', join(projectRoot.path, 'remote.git'), 'main')
        gitServer = await startTestGitServer(projectRoot.path, USERNAME, PASSWORD)
        source.git('remote', 'add', 'origin', `${gitServer.address}/remote.git`)
        source.git('config', 'branch.main.remote', 'origin')
        source.git('config', 'branch.main.merge', 'refs/heads/main')
        session = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource: 'installed' }),
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            () => new Asker({ server: questionServer, scriptPath: async () => scriptPath, askUser })
        )
        await session.checkGit()
        await session.open(source.path)
    })

    afterEach(() => {
        vi.unstubAllEnvs()
        session.close()
        gitServer.close()
        source.remove()
        projectRoot.remove()
    })

    it('signs in with one question', async () => {
        const record = await session.fetch()

        expect(record.exitCode).toBe(0)
        expect(asked).toEqual([
            { kind: 'sign-in', address: gitServer.address, username: null, isRetry: false }
        ])
    })

    it('reads the tags after a push without asking again', async () => {
        source.git('tag', 'v1')
        source.git('push', '-q', join(projectRoot.path, 'remote.git'), 'v1')
        source.writeFile('second.txt', 'second\n')
        source.git('add', '--', 'second.txt')
        source.git('commit', '-qm', 'Add second.txt')

        const record = await session.push()

        expect(record.exitCode).toBe(0)
        expect(asked).toHaveLength(1)
        expect((await session.readTags()).remoteTags).toEqual({ remote: 'origin', names: ['v1'] })
    })

    it('asks once for a pull then push', async () => {
        source.writeFile('second.txt', 'second\n')
        source.git('add', '--', 'second.txt')
        source.git('commit', '-qm', 'Add second.txt')

        const records = await session.pullThenPush('merge')

        expect(records.map((record) => record.exitCode)).toEqual([0, 0])
        expect(asked).toHaveLength(1)
    })

    it('gives two remotes on one server the same answer', async () => {
        source.git('remote', 'add', 'other', `${gitServer.address}/remote.git`)

        const record = await session.fetch()

        expect(record.exitCode).toBe(0)
        expect(asked).toHaveLength(1)
    })

    it('fails as a sign-in failure with a wrong password', async () => {
        answerWith = () => ({ username: USERNAME, secret: 'wrong' })

        const record = await session.fetch()

        expect(record.exitCode).not.toBe(0)
        expect(isSignInFailure(record.output)).toBe(true)
    })

    it('says the question was cancelled, and asks nothing more', async () => {
        source.git('remote', 'add', 'other', `${gitServer.address}/remote.git`)
        answerWith = () => null

        const record = await session.fetch()

        expect(record.exitCode).not.toBe(0)
        expect(record.output).toBe(CANCELLED_QUESTION_OUTPUT)
        expect(isSignInFailure(record.output)).toBe(false)
        expect(asked).toHaveLength(1)
    })

    it('never asks during an automatic fetch', async () => {
        const record = await session.fetch(false)

        expect(record.exitCode).not.toBe(0)
        expect(isSignInFailure(record.output)).toBe(true)
        expect(asked).toEqual([])
    })

    it('asks while cloning', async () => {
        const parentFolder = join(projectRoot.path, 'clones')
        source.git('init', '-q', parentFolder)

        const result = await session.clone(`${gitServer.address}/remote.git`, parentFolder, () => undefined)

        expect(result).toMatchObject({ kind: 'cloned', record: { exitCode: 0 } })
        expect(asked).toHaveLength(1)
    })

    it('passes accented letters in the question', async () => {
        const address = 'https://exämple.invalid'
        const action = {
            typedArguments: ['credential', 'fill'],
            gitArguments: ['credential', 'fill'],
            stdin: 'protocol=https\nhost=exämple.invalid\n\n'
        }
        const asker = new Asker({ server: questionServer, scriptPath: async () => scriptPath, askUser })

        const record = await asker.run({ gitPath: testGitPath() }, action)

        expect(asked[0]).toMatchObject({ kind: 'sign-in', address })
        expect(record.output).toContain(`password=${PASSWORD}`)
    })

    it('uses the program in core.askPass instead of asking', async () => {
        source.writeExecutable(
            'own-askpass.sh',
            '#!/bin/sh\ncase "$1" in Username*) echo me@example.com ;; *) echo "pa ss\\\\wörd" ;; esac\n'
        )
        source.git('config', 'core.askPass', './own-askpass.sh')

        const record = await session.fetch()

        expect(record.exitCode).toBe(0)
        expect(asked).toEqual([])
    })

    it('stops git when a security key touch is cancelled', async () => {
        source.writeExecutable(
            'fake-ssh.sh',
            'SSH_ASKPASS_PROMPT=none "$SSH_ASKPASS" "Confirm user presence for key"\nsleep 30\n'
        )
        vi.stubEnv('GIT_SSH_COMMAND', `sh '${source.path.replaceAll('\\', '/')}/fake-ssh.sh'`)
        vi.stubEnv('GIT_SSH_VARIANT', 'simple')
        source.git('remote', 'set-url', 'origin', 'git@example.invalid:repo.git')
        answerWith = () => null
        const startedAt = Date.now()

        const record = await session.fetch()

        expect(asked).toMatchObject([{ kind: 'touch-key' }])
        expect(record).toMatchObject({ exitCode: 1, output: CANCELLED_QUESTION_OUTPUT })
        expect(Date.now() - startedAt).toBeLessThan(20_000)
    })

    describe('from ssh', () => {
        // Stands in for ssh: asks for a passphrase as many times as it is told, and then fails.
        function useFakeSsh(timesAsked: number): void {
            const ask = `"$SSH_ASKPASS" "Enter passphrase for key '/keys/id': " >> '${source.path.replaceAll('\\', '/')}/answers'`
            source.writeExecutable('fake-ssh.sh', `${`${ask}\n`.repeat(timesAsked)}exit 255\n`)
            vi.stubEnv('GIT_SSH_COMMAND', `sh '${source.path.replaceAll('\\', '/')}/fake-ssh.sh'`)
            vi.stubEnv('GIT_SSH_VARIANT', 'simple')
            source.git('remote', 'set-url', 'origin', 'git@example.invalid:repo.git')
        }

        it('says the passphrase was wrong when the same ssh asks again', async () => {
            useFakeSsh(2)
            answerWith = () => ({ username: '', secret: 'passphrase' })

            await session.fetch()

            expect(asked.map((question) => question.isRetry)).toEqual([false, true])
        })

        it('gives another ssh the same passphrase', async () => {
            useFakeSsh(1)
            source.git('remote', 'add', 'other', 'git@example.invalid:repo.git')
            answerWith = () => ({ username: '', secret: 'passphrase' })

            await session.fetch()

            expect(asked).toHaveLength(1)
        })
    })
})
