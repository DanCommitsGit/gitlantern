// The hooks and helpers of the tests that run a rebase list in a session.
import { afterEach, beforeAll, beforeEach, expect } from 'vitest'
import type { RebaseResult } from '../shared/rebase-list'
import { createMemoryAppDataStore } from './app-data-store'
import {
    createRebaseTestRepository,
    tenLines,
    type RebaseTestRepository,
    type TestLine
} from './git/test-rebase-repository'
import { isolateGitEnvironment } from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'

// Swaps X and Y, which conflicts.
export const swapped: TestLine[] = [
    ['reword', 'Y', '# New Y\n\n# body'],
    ['pick', 'X'],
    ['reword', 'Other', '# New Other']
]

export interface RebaseListSession {
    openSession(repository?: RebaseTestRepository): Promise<RepositorySession>
    run(lines: TestLine[], movesOtherBranches?: boolean): Promise<RebaseResult>
    // Every commit's whole message, newest first, then an empty string.
    messages(): string[]
    waitingMessage(): Promise<string>
    resolveAndContinue(contents: string, message?: string): Promise<void>
    expectFinished(): Promise<void>
}

// Gives each test a repository with First, X, Y and Other, open in a session. `current` reads the test file's
// repository and session, and `use` sets them.
export function setUpRebaseListSession(
    current: () => { repository: RebaseTestRepository; session: RepositorySession },
    use: (repository: RebaseTestRepository, session: RepositorySession) => void
): RebaseListSession {
    // Kept here as well, so the folder is removed when the rest of the setup fails.
    let created: RebaseTestRepository

    async function openSession(repository = current().repository): Promise<RepositorySession> {
        const opened = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource: 'installed' })
        )
        await opened.checkGit()
        await opened.open(repository.path)
        return opened
    }

    function run(lines: TestLine[], movesOtherBranches = false): Promise<RebaseResult> {
        const { repository, session } = current()
        return session.runRebaseList(repository.request(lines, movesOtherBranches))
    }

    function messages(): string[] {
        const { repository } = current()
        return repository
            .git('log', '--format=%B%x00')
            .split('\0')
            .map((message) => message.trim())
    }

    async function waitingMessage(): Promise<string> {
        const { session } = current()
        const { operation } = await session.readStatus()
        const { summary, description } = operation!.message
        return description === '' ? summary : `${summary}\n\n${description}`
    }

    async function resolveAndContinue(contents: string, message?: string): Promise<void> {
        const { repository, session } = current()
        repository.writeFile('notes.txt', contents)
        repository.git('add', 'notes.txt')
        const [summary, ...description] = (message ?? (await waitingMessage())).split('\n\n')
        await session.continueOperation(summary, description.join('\n\n'))
    }

    async function expectFinished(): Promise<void> {
        const { repository, session } = current()
        expect((await session.readStatus()).operation).toBeNull()
        expect(repository.rebaseFolders()).toEqual([])
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    // X and Y change line 5 of notes.txt one after the other, so swapping them conflicts.
    beforeEach(async () => {
        const repository = createRebaseTestRepository()
        created = repository
        repository.commitFile('notes.txt', tenLines(), 'First')
        repository.commitFile('notes.txt', tenLines({ 5: 'x' }), 'X')
        repository.commitFile('notes.txt', tenLines({ 5: 'y' }), 'Y')
        repository.commitFile('other.txt', 'other\n', 'Other')
        use(repository, await openSession(repository))
    })

    afterEach(() => {
        created.remove()
    })

    return { openSession, run, messages, waitingMessage, resolveAndContinue, expectFinished }
}
