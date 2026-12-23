// The hooks and helpers of the undo and redo tests.
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { join, relative } from 'node:path'
import { afterEach, beforeAll, beforeEach, expect } from 'vitest'
import type { UndoOutcome } from '../shared/undo'
import { createMemoryAppDataStore } from './app-data-store'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'

export interface UndoHelpers {
    commitFile(path: string, contents: string, message: string): void
    untilRecorded(): Promise<void>
    repositoryState(): unknown
    expectDone(outcome: Promise<UndoOutcome>): Promise<void>
    expectRoundTrip(action: () => Promise<unknown>, label: string): Promise<void>
}

// Gives each test a repository with one commit, open in a session. `current` reads the test file's repository and
// session, and `use` sets them.
export function setUpUndo(
    current: () => { repository: TestRepository; session: RepositorySession },
    use: (repository: TestRepository, session: RepositorySession) => void
): UndoHelpers {
    function commitFile(path: string, contents: string, message: string): void {
        const { repository } = current()
        repository.writeFile(path, contents)
        repository.git('add', '--', path)
        repository.git('commit', '-qm', message)
    }

    function filesOnDisk(folder = current().repository.path): Record<string, string> {
        const { repository } = current()
        const files: Record<string, string> = {}
        for (const entry of readdirSync(folder, { withFileTypes: true })) {
            const path = join(folder, entry.name)
            if (entry.name === '.git') continue
            if (entry.isDirectory()) Object.assign(files, filesOnDisk(path))
            else files[relative(repository.path, path).replaceAll('\\', '/')] = readFileSync(path, 'utf8')
        }
        return files
    }

    function headCommit(): string | null {
        const { repository } = current()
        try {
            return repository.git('rev-parse', '--verify', '--quiet', 'HEAD').trim()
        } catch {
            return null
        }
    }

    // Waits until the checkpoint after the action is read. A change made sooner would be included in it.
    async function untilRecorded(): Promise<void> {
        const { session } = current()
        await session.readUndoState()
    }

    // What a round trip compares: where HEAD points, the branches and tags, the index, the files and the stashes.
    function repositoryState(): unknown {
        const { repository } = current()
        return {
            head: repository.git('symbolic-ref', '-q', 'HEAD').trim(),
            headCommit: headCommit(),
            refs: repository.git(
                'for-each-ref',
                '--format=%(refname) %(objectname) %(upstream)',
                'refs/heads',
                'refs/tags'
            ),
            index: repository.git('ls-files', '--stage'),
            status: repository.git('status', '--porcelain', '--untracked-files=all'),
            files: filesOnDisk(),
            stashes: repository.git('stash', 'list', '--format=%H %gs')
        }
    }

    async function expectDone(outcome: Promise<UndoOutcome>): Promise<void> {
        const result = await outcome
        expect(result.kind, JSON.stringify(result)).toBe('done')
    }

    // Runs the action, then checks Undo brings back the state before it and Redo the state after it.
    async function expectRoundTrip(action: () => Promise<unknown>, label: string): Promise<void> {
        const { session } = current()
        const before = repositoryState()
        await action()
        const after = repositoryState()
        expect(after).not.toEqual(before)
        expect((await session.readUndoState()).undo?.label).toBe(label)

        await expectDone(session.undo('undo'))
        expect(repositoryState()).toEqual(before)
        expect(await session.readUndoState()).toMatchObject({ undo: null, redo: { label } })

        await expectDone(session.undo('redo'))
        expect(repositoryState()).toEqual(after)
        expect(await session.readUndoState()).toMatchObject({ undo: { label }, redo: null })
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    // main has one commit with notes.txt.
    beforeEach(async () => {
        const repository = createTestRepository()
        const session = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource: 'installed' }),
            undefined,
            async (absolutePath) => rmSync(absolutePath)
        )
        use(repository, session)
        commitFile('notes.txt', 'start\n', 'Start')
        await session.checkGit()
        await session.open(repository.path)
    })

    afterEach(() => {
        current().repository.remove()
    })

    return {
        commitFile,
        untilRecorded,
        repositoryState,
        expectDone,
        expectRoundTrip
    }
}
