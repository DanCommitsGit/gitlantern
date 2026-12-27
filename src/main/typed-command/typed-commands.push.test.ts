// Which typed pushes ask before they run.
import { rmSync } from 'node:fs'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TypedCommandQuestion, TypedCommandResult } from '../../shared/gitlantern-api'
import {
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    type TestRepository
} from '../git/test-repository'
import { openTypedSession, typeCommand, untilOver, type TypedSession } from '../test-typed-session'

const UNCHECKED_TITLE = 'Push to origin without checking?'

describe('entering a typed push', () => {
    let repository: TestRepository
    let remote: ReturnType<typeof createBareRemote>
    let typed: TypedSession

    const run = (text: string, confirmedQuestions: string[] = []): Promise<TypedCommandResult> =>
        typed.session.typedCommands.run(text, { confirmedQuestions, trustedFolders: [] })

    async function question(text: string, confirmed: string[] = []): Promise<TypedCommandQuestion> {
        const result = await run(text, confirmed)
        if (result.kind !== 'question') throw new Error(`Asked nothing: ${JSON.stringify(result)}`)
        return result.question
    }

    async function expectNoQuestion(text: string): Promise<void> {
        const state = await typeCommand(typed.session, text)
        expect(state.exitCode, state.output).toBe(0)
    }

    // The remote gets a commit that this repository doesn't have on main.
    function divergeFromRemote(): void {
        repository.git('commit', '-q', '--allow-empty', '-m', 'Theirs')
        repository.git('push', '-q', 'origin', 'main')
        repository.git('reset', '-q', '--hard', 'HEAD~1')
        repository.git('commit', '-q', '--allow-empty', '-m', 'Mine')
    }

    beforeAll(() => isolateGitEnvironment())

    beforeEach(async () => {
        repository = createTestRepository()
        remote = createBareRemote()
        repository.git('commit', '-q', '--allow-empty', '-m', 'Start')
        repository.git('remote', 'add', 'origin', remote.path)
        repository.git('push', '-qu', 'origin', 'main')
        typed = await openTypedSession(repository)
    })

    afterEach(async () => {
        vi.unstubAllEnvs()
        await typed.session.dispose()
        repository.remove()
        remote.remove()
    })

    it.each(['git push -f origin main:new', 'git push --force-with-lease origin main'])(
        'asks nothing when git finds that %s loses nothing',
        async (line) => {
            const asked = await run(line)

            expect(asked.kind).toBe('started')
            await untilOver(typed.session)
        }
    )

    it('still asks when an earlier command of the line can change what the push loses', async () => {
        const asked = await question('git commit -q --amend --allow-empty -m Again && git push --force')

        expect(asked.title).toBe('Force push to origin?')
    })

    it('asks without branch names when the shell fills in a word, and pushes once confirmed', async () => {
        vi.stubEnv('PUSHED_BRANCH', 'main')
        const line = 'git push origin $PUSHED_BRANCH'

        const asked = await question(line)

        expect(asked).toMatchObject({
            title: UNCHECKED_TITLE,
            detail: "GitLantern couldn't check what this push would overwrite or delete on origin. Undo can't bring that back.",
            confirmLabel: 'Push anyway'
        })
        expect(asked.reason).toBeUndefined()
        expect((await run(line, [asked.id])).kind).toBe('started')
        await untilOver(typed.session)
    })

    it("asks with git's reason when the check of a mirror push fails", async () => {
        repository.git('config', 'remote.origin.mirror', 'true')
        rmSync(remote.path, { recursive: true, force: true, maxRetries: 5 })

        const asked = await question('git push')

        expect(asked.title).toBe(UNCHECKED_TITLE)
        expect(asked.reason).toContain('does not appear to be a git repository')
        expect((await run('git push', [asked.id])).kind).toBe('started')
        await untilOver(typed.session)
    })

    it('asks about each push of a line, also one that could not be checked', async () => {
        divergeFromRemote()
        vi.stubEnv('PUSHED_BRANCH', 'main')
        const line = 'git push -f origin main && git push origin $PUSHED_BRANCH'

        const first = await question(line)
        const second = await question(line, [first.id])

        expect(first.title).toBe('Overwrite main on origin?')
        expect(second.title).toBe(UNCHECKED_TITLE)
    })

    it('asks about a push that xargs adds words to', async () => {
        const asked = await question('git rev-parse --abbrev-ref HEAD | xargs git push origin')

        expect(asked.title).toBe(UNCHECKED_TITLE)
    })

    it("doesn't name a remote that xargs may replace", async () => {
        const asked = await question('git remote | xargs git push')

        expect(asked.title).toBe('Push to the remote without checking?')
    })

    it('asks nothing about a plain push whose check would fail', async () => {
        const state = await typeCommand(typed.session, 'git push origin no-such-branch')

        expect(state.exitCode).not.toBe(0)
    })

    it('asks nothing about a plain push beside a forced one', async () => {
        const asked = await question('git push origin no-such-branch; git push -f origin main')

        expect(asked.title).toBe('Force push to origin?')
    })

    it('asks nothing when git would refuse a forced push of a stale branch', async () => {
        divergeFromRemote()
        repository.git('update-ref', 'refs/remotes/origin/main', 'HEAD')

        const state = await typeCommand(typed.session, 'git push --force-with-lease origin main')

        expect(state.exitCode).not.toBe(0)
    })

    it('asks nothing about a plain push that git rejects', async () => {
        divergeFromRemote()
        repository.git('config', 'remote.origin.push', 'refs/heads/main:refs/heads/main')

        const state = await typeCommand(typed.session, 'git push origin')

        expect(state.exitCode).not.toBe(0)
    })

    it('still asks about a + refspec where it also forces submodules', async () => {
        repository.writeFile('.gitmodules', '')

        const asked = await question('git push origin +main:new')

        expect(asked.title).toBe('Force push to origin?')
    })

    it('asks nothing when asking is off', async () => {
        await typed.session.dispose()
        typed = await openTypedSession(repository, { ask: false })

        await expectNoQuestion('git push -f origin main')
    })
})
