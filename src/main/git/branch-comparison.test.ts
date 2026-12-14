import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readComparisonSummary } from './branch-comparison'
import { readComparedCommits } from './commit-log'
import { readComparedFileDiff } from './file-diff'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('branch comparison', () => {
    let repository: TestRepository
    let gitPath: string
    const comparison = { baseName: 'main', branchName: 'fix' }

    function location(): { gitPath: string; repositoryPath: string } {
        return { gitPath, repositoryPath: repository.path }
    }

    function commitFile(path: string, contents: string, message: string): void {
        repository.writeFile(path, contents)
        repository.git('add', '--', path)
        repository.git('commit', '-qm', message)
    }

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    // main: Start, Main change. fix, from Start: Fix one, Fix two.
    beforeEach(() => {
        repository = createTestRepository()
        repository.git('config', 'core.autocrlf', 'false')
        commitFile('shared.txt', 'start\n', 'Start')
        repository.git('switch', '-qc', 'fix')
        commitFile('fix.txt', 'one\n', 'Fix one')
        commitFile('shared.txt', 'start\nfixed\n', 'Fix two')
        repository.git('switch', '-q', 'main')
        commitFile('main.txt', 'main\n', 'Main change')
    })

    afterEach(() => {
        repository.remove()
    })

    it('lists the commits only the branch has, as git log main..fix', async () => {
        const page = await readComparedCommits(location(), comparison, 'only-in-branch', 0, 0)

        expect(page.record?.typedCommand).toBe('git log main..fix')
        expect(page.commits.map((commit) => [commit.subject, commit.side])).toEqual([
            ['Fix two', undefined],
            ['Fix one', undefined]
        ])
    })

    it('lists the commits only the base has, as git log fix..main', async () => {
        const page = await readComparedCommits(location(), comparison, 'only-in-base', 0, 0)

        expect(page.record?.typedCommand).toBe('git log fix..main')
        expect(page.commits.map((commit) => commit.subject)).toEqual(['Main change'])
    })

    it('marks which side has each commit in one list', async () => {
        const page = await readComparedCommits(location(), comparison, 'both', 0, 0)

        expect(page.record?.typedCommand).toBe('git log --left-right main...fix')
        expect(
            page.commits
                .map((commit) => [commit.subject, commit.side])
                .toSorted(([first], [second]) => String(first).localeCompare(String(second)))
        ).toEqual([
            ['Fix one', 'branch'],
            ['Fix two', 'branch'],
            ['Main change', 'base']
        ])
    })

    it('counts each side and lists the files the branch changed since it split off', async () => {
        const summary = await readComparisonSummary(location(), comparison)

        expect(summary).toEqual({
            onlyInBaseCount: 1,
            onlyInBranchCount: 2,
            files: [
                { status: 'A', path: 'fix.txt' },
                { status: 'M', path: 'shared.txt' }
            ]
        })
    })

    it('reads nothing once the branch is gone', async () => {
        repository.git('branch', '-qD', 'fix')

        expect(await readComparisonSummary(location(), comparison)).toBeNull()
    })

    it("diffs a file against the base's version where the branch split off", async () => {
        const diff = await readComparedFileDiff(
            location(),
            comparison,
            { status: 'M', path: 'shared.txt' },
            false,
            false
        )

        if (diff.kind !== 'text') throw new Error(`Expected a text diff, got ${diff.kind}`)
        expect(diff.hunks.flatMap((hunk) => hunk.lines).map((line) => [line.kind, line.text])).toEqual([
            ['context', 'start'],
            ['added', 'fixed']
        ])
        expect(diff.reachesEndOfFile).toBe(true)
        const mergeBase = repository.git('merge-base', 'main', 'fix').trim()
        expect(diff.oldSource).toEqual({ kind: 'object', objectName: `${mergeBase}:shared.txt` })
    })
})
