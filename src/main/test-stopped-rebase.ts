// A repository with First, A, B, C and D, each adding its own file, open in a session, to stop a rebase in.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect } from 'vitest'
import type { RebaseAction } from '../shared/rebase-list'
import type { RemainingCommits, RemainingCommitsRequest, RemainingLine } from '../shared/remaining-commits'
import { createMemoryAppDataStore } from './app-data-store'
import { createRebaseTestRepository, tenLines, type RebaseTestRepository } from './git/test-rebase-repository'
import { testGitPath } from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'

// A change to the lines read: the commits' subjects in their new order, each with an action and maybe a new message.
export type Change = [action: RebaseAction | 'merge' | 'command', subject: string, newMessage?: string]

export interface StoppedRebase {
    repository: RebaseTestRepository
    session: RepositorySession
    // A rebase typed in a terminal, with `edit` changing git's list.
    terminalRebase(edit: (todo: string) => string, ...options: string[]): void
    todoFile(): string
    startList(...lines: [RebaseAction, string, string?][]): Promise<void>
    // The request that puts the lines read into these stretches.
    changed(read: RemainingCommits, stretches: Change[][], stoppedMessage?: string): RemainingCommitsRequest
    save(stretches: Change[][], stoppedMessage?: string): Promise<void>
    // Every commit's whole message, newest first.
    messages(): string[]
    carryOn(): Promise<void>
    expectFinished(): Promise<void>
    // B and then C change the same line, so dropping B stops C on a conflict, which is then resolved.
    stopOnConflict(...after: [RebaseAction, string][]): Promise<void>
}

export async function createStoppedRebase(
    gitSource: 'installed' | 'included' = 'installed'
): Promise<StoppedRebase> {
    const repository = createRebaseTestRepository()
    repository.commitFile('notes.txt', tenLines(), 'First')
    for (const name of ['A', 'B', 'C', 'D']) repository.commitFile(`${name}.txt`, `${name}\n`, name)
    const session = new RepositorySession(
        createMemoryAppDataStore(),
        createMemorySettingsStore({ gitSource })
    )
    await session.checkGit()
    await session.open(repository.path)
    function terminalRebase(edit: (todo: string) => string, ...options: string[]): void {
        const script = join(repository.path, '.git', 'edit-list.cjs')
        repository.writeFile(
            '.git/edit-list.cjs',
            `const fs = require('node:fs')
            const [, , file] = process.argv
            fs.writeFileSync(file, (${edit.toString()})(fs.readFileSync(file, 'utf8')))`
        )
        const editor = `"${process.execPath}" "${script}"`.replaceAll('\\', '/')
        try {
            execFileSync(testGitPath(), ['-C', repository.path, 'rebase', '-i', ...options], {
                env: { ...process.env, GIT_SEQUENCE_EDITOR: editor, GIT_EDITOR: 'true' },
                stdio: 'ignore'
            })
        } catch {
            // It stopped on a conflict or a failed command.
        }
    }

    const todoFile = (): string =>
        readFileSync(join(repository.path, '.git', 'rebase-merge', 'git-rebase-todo'), 'utf8')

    function changed(
        read: RemainingCommits,
        stretches: Change[][],
        stoppedMessage?: string
    ): RemainingCommitsRequest {
        const subjectOf = (line: RemainingLine): string =>
            line.kind === 'command'
                ? line.text
                : read.rows.find((row) => row.hash === line.commitHash)!.message.summary
        const lines = read.stretches.flatMap((stretch) => stretch.lines)
        return {
            listId: read.listId,
            stoppedMessage:
                stoppedMessage === undefined ? null : { summary: stoppedMessage, description: '' },
            stretches: stretches.map((stretch) =>
                stretch.map(([action, subject, newMessage]): RemainingLine => {
                    const line = lines.find((candidate) => subjectOf(candidate) === subject)!
                    if (line.kind !== 'commit') return line
                    return {
                        ...line,
                        action: action as RebaseAction,
                        message:
                            newMessage === undefined ? line.message : { summary: newMessage, description: '' }
                    }
                })
            )
        }
    }

    async function save(stretches: Change[][], stoppedMessage?: string): Promise<void> {
        const read = await session.readRemainingCommits()
        await session.saveRemainingCommits(changed(read, stretches, stoppedMessage))
    }

    function messages(): string[] {
        return repository
            .git('log', '--format=%B%x00')
            .split('\0')
            .map((message) => message.trim())
            .filter(Boolean)
    }

    async function carryOn(): Promise<void> {
        const { operation } = await session.readStatus()
        await session.continueOperation(operation!.message.summary, operation!.message.description)
    }

    async function expectFinished(): Promise<void> {
        expect((await session.readStatus()).operation).toBeNull()
        expect(repository.rebaseFolders()).toEqual([])
    }

    async function startList(...lines: [RebaseAction, string, string?][]): Promise<void> {
        await session.runRebaseList(repository.request(lines))
    }

    async function stopOnConflict(...after: [RebaseAction, string][]): Promise<void> {
        repository.git('reset', '-q', '--hard', 'HEAD~4')
        repository.commitFile('other.txt', 'other\n', 'A')
        repository.commitFile('notes.txt', tenLines({ 5: 'b' }), 'B')
        repository.commitFile('notes.txt', tenLines({ 5: 'c' }), 'C')
        repository.commitFile('D.txt', 'D\n', 'D')
        await startList(['pick', 'A'], ['drop', 'B'], ['pick', 'C'], ...after)
        repository.writeFile('notes.txt', tenLines({ 5: 'c' }))
        repository.git('add', 'notes.txt')
    }

    return {
        repository,
        session,
        terminalRebase,
        todoFile,
        startList,
        changed,
        save,
        messages,
        carryOn,
        expectFinished,
        stopOnConflict
    }
}
