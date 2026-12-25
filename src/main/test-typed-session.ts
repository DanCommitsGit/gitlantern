// The helpers of the typed command tests.
import { expect } from 'vitest'
import type { CommandRecord } from '../shared/command-record'
import type { TypedCommandResult } from '../shared/gitlantern-api'
import type { CommandOutput } from '../shared/rebase-command'
import type { RefreshTrigger } from '../shared/settings'
import type { TypedCommandState } from '../shared/typed-command/typed-command-state'
import { createMemoryAppDataStore } from './app-data-store'
import type { RemoteCommands } from './git-questions/asker'
import type { TestRepository } from './git/test-repository'
import { RepositorySession, type AppDataStore } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'

export interface TypedSession {
    session: RepositorySession
    store: AppDataStore
    records: CommandRecord[]
    ended: CommandOutput[]
    states: TypedCommandState[]
    changeCount(): number
}

export async function openTypedSession(
    repository: TestRepository,
    {
        createAsker,
        ask = true,
        refreshTrigger = 'focus'
    }: { createAsker?: () => RemoteCommands; ask?: boolean; refreshTrigger?: RefreshTrigger } = {}
): Promise<TypedSession> {
    const store = createMemoryAppDataStore()
    const records: CommandRecord[] = []
    const states: TypedCommandState[] = []
    const ended: CommandOutput[] = []
    let changes = 0
    const session = new RepositorySession(
        store,
        createMemorySettingsStore({
            gitSource: 'installed',
            refreshTrigger,
            askBeforeTypedCommands: ask
        }),
        {
            onChange: () => changes++,
            onError: (error) => {
                throw error
            },
            onCommandsEnd: (command) => ended.push(command),
            onTypedCommandChanged: (state) => states.push(state),
            onTypedCommandRecord: (record) => records.push(record)
        },
        undefined,
        undefined,
        undefined,
        undefined,
        createAsker
    )
    await session.checkGit()
    await session.open(repository.path)
    return { session, store, records, ended, states, changeCount: () => changes }
}

/** Waits for the newest command to end. With `id`, for the command of that id, which may not have printed yet. */
export async function untilOver(session: RepositorySession, id?: string): Promise<TypedCommandState> {
    await expect
        .poll(
            () => {
                const state = session.typedCommands.readState()
                return state !== null && (id === undefined || state.id === id) && !state.isRunning
            },
            { timeout: 30_000 }
        )
        .toBe(true)
    return session.typedCommands.readState()!
}

/** Enters a line and confirms every question it asks. */
export async function enter(session: RepositorySession, text: string): Promise<TypedCommandResult> {
    const confirmedQuestions: string[] = []
    for (;;) {
        const result = await session.typedCommands.run(text, { confirmedQuestions, trustedFolders: [] })
        if (result.kind !== 'question') return result
        confirmedQuestions.push(result.question.id)
    }
}

/** Enters a line, confirms its questions and waits for it to end. */
export async function typeCommand(session: RepositorySession, text: string): Promise<TypedCommandState> {
    const result = await enter(session, text)
    if (result.kind !== 'started') throw new Error(`Didn't start: ${JSON.stringify(result)}`)
    return untilOver(session, result.id)
}
