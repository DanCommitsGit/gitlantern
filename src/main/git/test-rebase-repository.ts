import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { splitCommitMessage } from '../../shared/commit-message'
import type { RebaseAction, RebaseLine, RebaseRequest } from '../../shared/rebase-list'
import { createTestRepository, type TestRepository } from './test-repository'

// Ten lines, with the given ones replaced, so changes to different lines merge.
export function tenLines(replaced: Record<number, string> = {}): string {
    return Array.from({ length: 10 }, (_, index) => `${replaced[index + 1] ?? index + 1}\n`).join('')
}

// A list line as a test writes it: the action and the commit's subject, then a new message.
export type TestLine = [action: RebaseAction | 'merge', subject: string, newMessage?: string]

export interface RebaseTestRepository extends TestRepository {
    hashOf(revision: string): string
    hashOfSubject(subject: string): string
    commitFile(path: string, contents: string, message?: string): void
    read(path: string): string
    // Every commit's subject, newest first.
    subjects(range?: string): string[]
    // The request for these lines. The base is the first parent of the oldest listed commit on the current branch.
    request(lines: TestLine[], movesOtherBranches?: boolean): RebaseRequest
    // The rebase folders still in the git folder.
    rebaseFolders(): string[]
}

export function createRebaseTestRepository(folderPrefix?: string): RebaseTestRepository {
    const repository = createTestRepository(folderPrefix)
    const hashOf = (revision: string): string => repository.git('rev-parse', revision).trim()
    const hashOfSubject = (subject: string): string => {
        const found = repository
            .git('log', '--all', '--format=%H%x00%s')
            .split('\n')
            .find((line) => line.split('\0')[1] === subject)
        if (found === undefined) throw new Error(`No commit is called ${subject}`)
        return found.split('\0')[0]
    }
    return {
        ...repository,
        hashOf,
        hashOfSubject,
        commitFile: (path, contents, message = path) => {
            repository.writeFile(path, contents)
            repository.git('add', path)
            repository.git('commit', '-q', '--cleanup=verbatim', '-m', message)
        },
        read: (path) => readFileSync(join(repository.path, path), 'utf8'),
        subjects: (range = 'HEAD') =>
            repository.git('log', '--topo-order', '--format=%s', range).split('\n').filter(Boolean),
        request: (testLines, movesOtherBranches = false) => {
            const headHash = hashOf('HEAD')
            const lines = testLines.map(([action, subject, newMessage]): RebaseLine => {
                const commitHash = hashOfSubject(subject)
                return action === 'merge'
                    ? { kind: 'merge', commitHash }
                    : {
                          kind: 'commit',
                          action,
                          commitHash,
                          message: newMessage === undefined ? null : splitCommitMessage(newMessage)
                      }
            })
            const rows = repository.git('rev-list', '--first-parent', 'HEAD').split('\n')
            const oldest = Math.max(...lines.map((line) => rows.indexOf(line.commitHash)))
            const baseHash = rows[oldest + 1] || null
            return { headHash, baseHash, lines, movesOtherBranches, onto: null, keepsMerges: true }
        },
        rebaseFolders: () => {
            try {
                return readdirSync(join(repository.path, '.git', 'gitlantern-rebase'))
            } catch {
                return []
            }
        }
    }
}
