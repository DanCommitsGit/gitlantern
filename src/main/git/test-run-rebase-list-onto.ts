// The helpers of the tests that run the list of `feature` onto another place.
import { expect } from 'vitest'
import type { RebaseRequest, RebaseResult } from '../../shared/rebase-list'
import { readRebaseList } from './read-rebase-list'
import type { GitRepository } from './run-git'
import { runRebaseList } from './run-rebase-list'
import type { RebaseTestRepository, TestLine } from './test-rebase-repository'

export const onto = { kind: 'branch', name: 'main' } as const

export interface OntoRuns {
    // The request for the list of `feature` onto main, with each line given as an action and a subject.
    ontoRequest(lines: TestLine[], keepsMerges?: boolean, oldestHash?: string): Promise<RebaseRequest>
    // Runs the list without git's rebase, then with it, and expects the same history from both.
    runBothWays(lines: TestLine[], keepsMerges?: boolean, oldestHash?: string): Promise<RebaseResult>
}

export function createOntoRuns(
    current: () => RebaseTestRepository,
    inRepository: () => GitRepository
): OntoRuns {
    // The request for the list of `feature` onto main, with each line given as an action and a subject.
    async function ontoRequest(
        lines: TestLine[],
        keepsMerges = true,
        oldestHash?: string
    ): Promise<RebaseRequest> {
        const list = await readRebaseList(inRepository(), { onto, keepsMerges, oldestHash })
        const rows = list.rows.filter((row) => row.leftOut === null)
        // A copy not named in `lines` stays dropped, as it is when the list opens.
        const dropped = rows.filter(
            (row) => row.isAlreadyThere && !lines.some(([, subject]) => subject === row.subject)
        )
        const allLines: TestLine[] = [...dropped.map((row): TestLine => ['drop', row.subject]), ...lines]
        return {
            headHash: list.headHash,
            baseHash: list.baseHash,
            onto: list.onto,
            keepsMerges,
            movesOtherBranches: true,
            lines: allLines.map(([action, subject]) => {
                const commitHash = rows.find((row) => row.subject === subject)!.hash
                return action === 'merge'
                    ? { kind: 'merge', commitHash }
                    : { kind: 'commit', action, commitHash, message: null }
            })
        }
    }

    // HEAD's commits and the branches, with each parent written as its subject instead of its hash.
    function history(): string {
        const repository = current()
        const subjects = new Map(
            repository
                .git('log', '--all', '--format=%H %s')
                .split('\n')
                .map((line) => [line.slice(0, 40), line.slice(41)])
        )
        const commits = repository.git('log', '--topo-order', '--format=%T %an %s / %P', 'HEAD')
        return (
            commits.replace(/(?<= \/ .*)[0-9a-f]{40}/g, (hash) => subjects.get(hash) ?? hash) +
            repository.git('for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads')
        )
    }

    // Runs the list without git's rebase, then with git's, which an "edit" line needs, and expects the same history.
    async function runBothWays(
        lines: TestLine[],
        keepsMerges = true,
        oldestHash?: string
    ): Promise<RebaseResult> {
        const repository = current()
        const refs = repository
            .git('for-each-ref', '--format=update %(refname) %(objectname)', 'refs/heads')
            .trim()
        const request = await ontoRequest(lines, keepsMerges, oldestHash)
        const result = await runRebaseList(inRepository(), request)
        expect(result).toMatchObject({ isStopped: false, record: { exitCode: 0 } })
        const expected = history()

        repository.git('switch', '-q', '--detach')
        for (const update of refs.split('\n')) repository.git('update-ref', ...update.split(' ').slice(1))
        repository.git('switch', '-q', 'feature')
        const [first, ...others] = lines
        const stopping = await runRebaseList(
            inRepository(),
            await ontoRequest([['edit', first[1]], ...others], keepsMerges, oldestHash)
        )
        expect(stopping).toMatchObject({ isAtEdit: true })
        repository.git('rebase', '--continue')
        expect(history()).toBe(expected)
        return result
    }

    return { ontoRequest, runBothWays }
}
