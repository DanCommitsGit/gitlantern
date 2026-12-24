import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    createRebaseTestRepository,
    type RebaseTestRepository,
    type TestLine
} from './git/test-rebase-repository'
import { commitRequest, isolateGitEnvironment } from './git/test-repository'
import { createMemoryAppDataStore } from './app-data-store'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'
import type { RebaseCommands } from '../shared/rebase-command'
import type { RebaseResult } from '../shared/rebase-list'
import type { Pause } from '../shared/repository-types'
import type { RemainingLine } from '../shared/remaining-commits'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(isolateGitEnvironment)

describe.each(['installed', 'included'] as const)('a rebase with commands, using the %s git', (gitSource) => {
    let repository: RebaseTestRepository
    let session: RepositorySession
    // Outside the repository, for what the commands write.
    let folder: string

    beforeEach(async () => {
        repository = createRebaseTestRepository()
        folder = realpathSync.native(mkdtempSync(join(tmpdir(), 'gitlantern commands ')))
        for (const name of ['First', 'Second', 'Third']) repository.commitFile(name, `${name}\n`, name)
        session = new RepositorySession(createMemoryAppDataStore(), createMemorySettingsStore({ gitSource }))
        await session.checkGit()
        await session.open(repository.path)
    })

    afterEach(async () => {
        await session.endCommandRun()
        repository.remove()
        rmSync(folder, { recursive: true, force: true })
    })

    const file = (name: string): string => `"${join(folder, name).replaceAll('\\', '/')}"`
    const logHead = (label: string): string => `echo "${label} $(git log -1 --format=%s)" >>${file('ran')}`
    const ran = (): string[] => readFileSync(join(folder, 'ran'), 'utf8').trim().split('\n')
    const everyCommit = (command: string): RebaseCommands => ({ placed: [], afterEveryCommit: command })

    function run(lines: TestLine[], commands: RebaseCommands): Promise<RebaseResult> {
        return session.runRebaseList({ ...repository.request(lines), commands })
    }

    const picks: TestLine[] = [
        ['pick', 'Second'],
        ['pick', 'Third']
    ]

    async function pause(): Promise<Pause> {
        const { operation } = await session.readStatus()
        return operation!.pause!
    }

    async function expectFinished(): Promise<void> {
        expect((await session.readStatus()).operation).toBeNull()
        expect(repository.rebaseFolders()).toEqual([])
    }

    function after(subject: string, command: string): RebaseCommands {
        return { placed: [{ afterHash: repository.hashOfSubject(subject), command }], afterEveryCommit: null }
    }

    it('runs a command after every commit and keeps the commits as they are', async () => {
        const headHash = repository.hashOf('HEAD')

        const result = await run(picks, everyCommit(logHead('at')))

        expect(result).toMatchObject({ isStopped: false, isAtCommand: false })
        expect(result.record.exitCode).toBe(0)
        expect(result.record.typedCommand).toContain('-x')
        expect(ran()).toEqual(['at Second', 'at Third'])
        expect(repository.hashOf('HEAD')).toBe(headHash)
        await expectFinished()
    })

    it('runs a command before the first commit, and after a whole squash group', async () => {
        await run(
            [
                ['pick', 'Second'],
                ['fixup', 'Third']
            ],
            {
                placed: [
                    { afterHash: null, command: logHead('start') },
                    { afterHash: repository.hashOfSubject('Second'), command: logHead('own') }
                ],
                afterEveryCommit: logHead('every')
            }
        )

        expect(ran()).toEqual(['start First', 'own Second', 'every Second'])
        expect(repository.subjects()).toEqual(['Second', 'First'])
        expect(repository.read('Third')).toBe('Third\n')
    })

    it('runs the command after each commit of a merged branch and after the merge', async () => {
        repository.git('switch', '-qc', 'side', 'HEAD~1')
        repository.commitFile('Side', 'side\n', 'Side')
        repository.git('switch', '-q', '-')
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge side', 'side')
        const headHash = repository.hashOf('HEAD')

        const result = await run(
            [
                ['pick', 'Second'],
                ['pick', 'Third'],
                ['merge', 'Merge side']
            ],
            everyCommit(logHead('at'))
        )

        expect(result.record.exitCode).toBe(0)
        expect(ran().sort()).toEqual(['at Merge side', 'at Second', 'at Side', 'at Third'])
        expect(repository.hashOf('HEAD')).toBe(headHash)
        await expectFinished()
    })

    it('stops at a failed command, which Continue passes', async () => {
        const result = await run(picks, after('Second', 'echo broken; exit 1'))

        expect(result).toMatchObject({
            isStopped: true,
            isAtCommand: true,
            command: { command: 'echo broken; exit 1', exitCode: 1, output: 'broken\n' }
        })
        expect(await pause()).toMatchObject({
            why: 'command',
            command: 'echo broken; exit 1',
            outcome: 'failed',
            after: { summary: 'Second' },
            isRescheduled: false
        })
        expect(await session.readCommandOutput()).toMatchObject({ output: 'broken\n' })

        expect(await session.continueOperation('', '')).toMatchObject({ isAtCommand: false })
        await expectFinished()
    })

    it('runs a failed command again, changed', async () => {
        await run(picks, after('Third', 'exit 1'))

        expect(await session.runCommandAgain('echo again; exit 2')).toMatchObject({
            isAtCommand: true,
            command: { command: 'echo again; exit 2', exitCode: 2 }
        })
        const result = await session.runCommandAgain(logHead('fixed'))

        expect(result).toMatchObject({ isAtCommand: false, command: { exitCode: 0 } })
        expect(ran()).toEqual(['fixed Third'])
        await expectFinished()
    })

    it('reports progress while the only command of a step is still running', async () => {
        const onCommandProgress = vi.fn()
        const listener = { onChange: () => {}, onError: () => {}, onCommandProgress }
        const settings = createMemorySettingsStore({ gitSource, refreshTrigger: 'never' })
        const watched = new RepositorySession(createMemoryAppDataStore(), settings, listener)
        await watched.checkGit()
        await watched.open(repository.path)
        await watched.runRebaseList({ ...repository.request(picks), commands: after('Third', 'exit 1') })
        onCommandProgress.mockClear()

        const running = watched.runCommandAgain(`echo started >${file('started')}; sleep 60`)
        await vi.waitFor(() => expect(existsSync(join(folder, 'started'))).toBe(true), { timeout: 30_000 })

        await vi.waitFor(() => expect(onCommandProgress).toHaveBeenCalled(), { timeout: 5_000 })
        // A command run again and changed is still the only command.
        expect((await watched.readStatus()).operation).toMatchObject({
            running: { command: { number: 1, count: 1 } }
        })
        await watched.endCommandRun()
        await running
    })

    it('amends the commit and runs the command again, which can fail again', async () => {
        await run(picks, after('Third', `test -f ${file('flag')}`))
        const stepsDone = (await session.readStatus()).operation!.stepsDone!

        repository.writeFile('Third', 'amended\n')
        repository.git('add', 'Third')
        const amend = { ...commitRequest('Third', ''), amend: true }
        expect(await session.amendAndContinue(amend)).toMatchObject({ isAmended: true, isAtCommand: true })
        const { operation } = await session.readStatus()
        expect(operation!.stepsDone).toBeGreaterThan(stepsDone)

        writeFileSync(join(folder, 'flag'), '')
        repository.writeFile('Third', 'amended twice\n')
        repository.git('add', 'Third')
        expect(await session.amendAndContinue(amend)).toMatchObject({ isAtCommand: false })

        expect(repository.read('Third')).toBe('amended twice\n')
        expect(repository.subjects()).toEqual(['Third', 'Second', 'First'])
        await expectFinished()
    })

    it('stops where a command leaves a changed file', async () => {
        await run(picks, after('Second', 'echo changed >Second'))

        expect(await pause()).toMatchObject({ why: 'command', outcome: 'left-changes' })
        await expect(session.runCommandAgain('true')).rejects.toThrow('Commit or restore')
    })

    it('runs a rescheduled command again once the file that it changed is restored', async () => {
        repository.git('config', 'rebase.rescheduleFailedExec', 'true')
        await run(picks, after('Second', 'echo changed >Second'))
        expect(await pause()).toMatchObject({ outcome: 'left-changes', isRescheduled: true })

        repository.git('restore', 'Second')
        const result = await session.runCommandAgain(logHead('again'))

        expect(result).toMatchObject({ isAtCommand: false })
        expect(ran()).toEqual(['again Second'])
        await expectFinished()
    })

    it('has git run a failed command again with rebase.rescheduleFailedExec', async () => {
        repository.git('config', 'rebase.rescheduleFailedExec', 'true')
        await run(picks, after('Second', `test -f ${file('flag')}`))

        expect(await pause()).toMatchObject({ isRescheduled: true })
        expect(await session.continueOperation('', '')).toMatchObject({ isAtCommand: true })

        writeFileSync(join(folder, 'flag'), '')
        await session.runCommandAgain(`test -f ${file('flag')}`)
        expect(repository.subjects()).toEqual(['Third', 'Second', 'First'])
        await expectFinished()
    })

    async function remainingLines(): Promise<{ listId: string; lines: RemainingLine[] }> {
        const { listId, stretches } = await session.readRemainingCommits()
        return { listId, lines: stretches.flatMap((stretch) => stretch.lines) }
    }

    it.each([
        ['Third', 'the last thing left'],
        ['Second', 'followed by a commit']
    ])('takes out of Remaining commits a command after %s, %s', async (subject) => {
        repository.git('config', 'rebase.rescheduleFailedExec', 'true')
        await run(picks, after(subject, 'exit 1'))

        expect((await session.readStatus()).operation).toMatchObject({ hasRemainingCommits: true })
        const { listId, lines } = await remainingLines()
        expect(lines[0]).toMatchObject({ kind: 'command', command: 'exit 1' })
        const kept = lines.filter((line) => line.kind !== 'command')
        await session.saveRemainingCommits({ listId, stoppedMessage: null, stretches: [kept] })
        await session.continueOperation('', '')

        expect(repository.subjects()).toEqual(['Third', 'Second', 'First'])
        await expectFinished()
    })

    it('changes a command in Remaining commits', async () => {
        await run(picks, {
            placed: [
                { afterHash: repository.hashOfSubject('Second'), command: 'exit 1' },
                { afterHash: repository.hashOfSubject('Third'), command: 'exit 3' }
            ],
            afterEveryCommit: null
        })
        const { listId, lines } = await remainingLines()
        const changed = lines.map((line) =>
            line.kind === 'command' ? { ...line, command: logHead('changed') } : line
        )

        await session.saveRemainingCommits({ listId, stoppedMessage: null, stretches: [changed] })
        const result = await session.continueOperation('', '')

        expect(result).toMatchObject({ isAtCommand: false, command: { exitCode: 0 } })
        expect(ran()).toEqual(['changed Third'])
        await expectFinished()
    })

    it('refuses changes while a command runs, and Stop ends it', async () => {
        const running = run(picks, after('Second', `echo started >${file('started')}; sleep 60`))
        await vi.waitFor(() => expect(existsSync(join(folder, 'started'))).toBe(true), { timeout: 30_000 })

        const { operation } = await session.readStatus()
        expect(operation).toMatchObject({
            running: { command: { after: { summary: 'Second' }, number: 1, count: 1 } }
        })
        expect(operation!.pause).toBeUndefined()
        expect(session.isRunningCommand()).toBe(true)
        await expect(session.continueOperation('', '')).rejects.toThrow('still running')
        await session.stopCommand()

        expect(await running).toMatchObject({ isAtCommand: true, command: { wasStopped: true } })
        expect(session.isRunningCommand()).toBe(false)
        expect(await pause()).toMatchObject({ why: 'command', outcome: 'stopped' })
        await session.continueOperation('', '')
        await expectFinished()
    })
})
