import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { COMMAND_IS_RUNNING } from '../command-is-running'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from '../git/test-repository'
import { enter, openTypedSession, untilOver, type TypedSession } from '../test-typed-session'

describe('a running typed command', () => {
    let repository: TestRepository
    let typed: TypedSession

    const lockPath = (): string => join(repository.path, '.git', 'index.lock')

    function runningId(): string {
        return typed.session.typedCommands.readState()!.id
    }

    // `git add` of a .slow file holds index.lock while its clean filter runs. The filter is quick for Undo's own
    // index, which GIT_INDEX_FILE names.
    async function startSlowAdd(): Promise<void> {
        repository.writeFile('.git/info/attributes', '*.slow filter=slow\n')
        repository.git('config', 'filter.slow.clean', 'test -n "$GIT_INDEX_FILE" || sleep 20; cat')
        repository.writeFile('a.slow', 'slow\n')
        expect((await enter(typed.session, 'git add a.slow')).kind).toBe('started')
        await expect.poll(() => existsSync(lockPath()), { timeout: 15_000 }).toBe(true)
    }

    beforeAll(() => isolateGitEnvironment())

    beforeEach(async () => {
        repository = createTestRepository()
        repository.writeFile('notes.txt', 'start\n')
        repository.git('add', '.')
        repository.git('commit', '-qm', 'Start')
        typed = await openTypedSession(repository)
    })

    afterEach(async () => {
        await typed.session.dispose()
        repository.remove()
    })

    it('locks the repository, and stopping leaves no index.lock', async () => {
        await startSlowAdd()

        expect(typed.session.isRunningCommand()).toBe(true)
        expect(typed.session.isRunningRebaseCommand()).toBe(false)
        expect((await typed.session.readStatus()).isTypedCommandRunning).toBe(true)
        await expect(enter(typed.session, 'git status')).rejects.toThrow(COMMAND_IS_RUNNING)

        typed.session.typedCommands.stop('another id')
        expect(typed.session.typedCommands.readState()!.isRunning).toBe(true)
        typed.session.typedCommands.stop(runningId())

        expect(await untilOver(typed.session)).toMatchObject({ wasStopped: true, exitCode: null })
        expect(existsSync(lockPath())).toBe(false)
        expect(typed.session.isRunningCommand()).toBe(false)
        expect((await typed.session.readStatus()).isTypedCommandRunning).toBeUndefined()
        expect(typed.records).toMatchObject([{ exitCode: 1 }])
        expect((await typed.session.stageFiles(['notes.txt'], false)).kind).toBe('staged')
    })

    it('leaves an index.lock that was there before', async () => {
        writeFileSync(lockPath(), '')
        await enter(typed.session, 'git commit --allow-empty -m two; sleep 20')
        typed.session.typedCommands.stop(runningId())
        await untilOver(typed.session)

        expect(existsSync(lockPath())).toBe(true)
    })

    it('ends when the window closes', async () => {
        await startSlowAdd()
        await typed.session.endCommandRun()

        expect(typed.session.isRunningCommand()).toBe(false)
        expect(existsSync(lockPath())).toBe(false)
    })

    it('ends when the session is disposed, without reporting', async () => {
        await startSlowAdd()
        await typed.session.dispose()

        expect(existsSync(lockPath())).toBe(false)
        expect(typed.records).toEqual([])
    })

    it('tells the window to read a watched repository only once the command ends', async () => {
        await typed.session.dispose()
        typed = await openTypedSession(repository, { refreshTrigger: 'repository-change' })
        await new Promise((resolve) => setTimeout(resolve, 1000))
        const before = typed.changeCount()

        await enter(typed.session, 'git commit --allow-empty -m two; echo two > new.txt; sleep 4')
        await new Promise((resolve) => setTimeout(resolve, 3000))
        expect(typed.changeCount()).toBe(before)
        await untilOver(typed.session)

        expect(typed.changeCount()).toBeGreaterThan(before)
    })

    it('leaves a stopped rebase shown as stopped', async () => {
        repository.git('switch', '-qc', 'fix')
        repository.writeFile('notes.txt', 'fix\n')
        repository.git('commit', '-qam', 'Fix')
        repository.git('switch', '-q', 'main')
        repository.writeFile('notes.txt', 'main\n')
        repository.git('commit', '-qam', 'Main')
        repository.git('switch', '-q', 'fix')
        expect(() => repository.git('rebase', 'main')).toThrow()
        await startSlowAdd()

        const { operation } = await typed.session.readStatus()
        expect(operation).toMatchObject({ kind: 'rebase' })
        expect(operation!.running).toBeUndefined()
        typed.session.typedCommands.stop(runningId())
        await untilOver(typed.session)
    })

    it('locks nothing while it only reads, and takes input', async () => {
        await enter(typed.session, 'git cat-file --batch-check')

        expect(typed.session.isRunningCommand()).toBe(false)
        await expect(enter(typed.session, 'git status')).rejects.toThrow(COMMAND_IS_RUNNING)
        typed.session.typedCommands.answer(runningId(), 'HEAD')
        typed.session.typedCommands.endInput(runningId())
        const state = await untilOver(typed.session)
        expect(state.output).toContain('commit')
        expect(state).toMatchObject({ exitCode: 0, onlyReads: true })
    })

    it("doesn't start while another action runs", async () => {
        const { promise, resolve } = Promise.withResolvers<void>()
        const acting = typed.session.whileActing(() => promise)

        await expect(enter(typed.session, 'git status')).rejects.toThrow(COMMAND_IS_RUNNING)
        resolve()
        await acting
        expect((await enter(typed.session, 'git status')).kind).toBe('started')
        await untilOver(typed.session)
    })
})
