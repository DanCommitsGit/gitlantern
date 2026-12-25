// The requests a window makes when it reloads after a crash, while its session runs a command.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { IPC_CHANNELS } from '../shared/gitlantern-api'
import { ALLOWED_WHILE_COMMAND_RUNS } from './allowed-while-command-runs'
import { COMMAND_IS_RUNNING } from './command-is-running'
import { createRebaseTestRepository } from './git/test-rebase-repository'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from './git/test-repository'
import type { RepositorySession } from './repository-session'
import { enter, openTypedSession, untilOver, type TypedSession } from './test-typed-session'

beforeAll(isolateGitEnvironment)

it('takes the requests of a window that reloads, and none that changes the repository', () => {
    for (const channel of [IPC_CHANNELS.checkGit, IPC_CHANNELS.openStartupRepository]) {
        expect(ALLOWED_WHILE_COMMAND_RUNS).toContain(channel)
    }
    for (const channel of [IPC_CHANNELS.openRepository, IPC_CHANNELS.trustPendingRepository]) {
        expect(ALLOWED_WHILE_COMMAND_RUNS).not.toContain(channel)
    }
})

async function reload(session: RepositorySession, path: string): Promise<void> {
    expect((await session.checkGit()).state).toBe('ok')
    expect(await session.openStartup(path)).toMatchObject({
        kind: 'opened',
        repository: { path: session.openRepositoryPath() }
    })
}

describe('a window that reloads', () => {
    let repository: TestRepository
    let typed: TypedSession
    let other: TestRepository

    beforeEach(async () => {
        repository = createTestRepository()
        other = createTestRepository()
        repository.git('commit', '-q', '--allow-empty', '-m', 'Start')
        typed = await openTypedSession(repository)
    })

    afterEach(async () => {
        await typed.session.dispose()
        repository.remove()
        other.remove()
    })

    it.each([
        ['changes the repository', 'git commit --allow-empty -m two; sleep 20'],
        ['only reads', 'git cat-file --batch-check']
    ])('keeps a typed command that %s', async (_kind, line) => {
        const { session } = typed
        await enter(session, line)

        await reload(session, session.openRepositoryPath()!)

        const state = session.typedCommands.readState()!
        expect(state.isRunning).toBe(true)
        await expect(session.openStartup(other.path)).rejects.toThrow(COMMAND_IS_RUNNING)
        session.typedCommands.stop(state.id)
        await untilOver(session)
        expect(typed.records).toHaveLength(1)
    })

    it('keeps a rebase that runs a command', async () => {
        const rebased = createRebaseTestRepository()
        try {
            for (const name of ['First', 'Second']) rebased.commitFile(name, `${name}\n`, name)
            const { session } = typed
            await session.open(rebased.path)
            const run = session.runRebaseList({
                ...rebased.request([['pick', 'Second']]),
                commands: { placed: [], afterEveryCommit: 'sleep 20' }
            })
            await expect
                .poll(async () => (await session.readStatus()).operation?.running, { timeout: 15_000 })
                .toBeDefined()

            await reload(session, session.openRepositoryPath()!)

            expect((await session.readStatus()).operation?.running).toBeDefined()
            await session.stopCommand()
            await run
        } finally {
            await typed.session.endCommandRun()
            rebased.remove()
        }
    })
})
