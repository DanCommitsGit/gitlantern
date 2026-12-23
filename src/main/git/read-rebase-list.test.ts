import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readRebaseList } from './read-rebase-list'
import { readRewriteBlock } from './rewrite-details'
import type { GitRepository } from './run-git'
import { createRebaseTestRepository, type RebaseTestRepository } from './test-rebase-repository'
import { createBareRemote, isolateGitEnvironment, testGitPath } from './test-repository'

describe('reading the list for an interactive rebase', () => {
    let repository: RebaseTestRepository
    let remote: ReturnType<typeof createBareRemote>

    function inRepository(): GitRepository {
        return { gitPath: testGitPath(), repositoryPath: repository.path }
    }

    function subjectsOf(rows: { subject: string }[]): string[] {
        return rows.map((row) => row.subject)
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    // First, A, then "Merge" of a side branch with S, then B and C.
    beforeEach(() => {
        repository = createRebaseTestRepository()
        remote = createBareRemote()
        repository.commitFile('first', '1\n', 'First')
        repository.commitFile('a', 'a\n', 'A')
        repository.git('switch', '-q', '-c', 'side')
        repository.commitFile('s', 's\n', 'S')
        repository.git('switch', '-q', 'main')
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge', 'side')
        repository.commitFile('b', 'b\n', 'B\n\nWhy B')
        repository.commitFile('c', 'c\n', 'C')
    })

    afterEach(() => {
        repository.remove()
        remote.remove()
    })

    it('lists rows along first parents, newest first', async () => {
        const list = await readRebaseList(inRepository(), { oldestHash: repository.hashOfSubject('A') })

        expect(subjectsOf(list.rows)).toEqual(['C', 'B', 'Merge', 'A'])
        expect(list.rows.map((row) => row.isMerge)).toEqual([false, false, true, false])
        expect(list.rows[1].message).toEqual({ summary: 'B', description: 'Why B' })
        expect(list).toMatchObject({
            headHash: repository.hashOf('HEAD'),
            branchName: 'main',
            baseHash: repository.hashOfSubject('First'),
            hasOlder: true,
            pushedTo: null,
            pushedHashes: [],
            movesBranchesByDefault: false,
            placesFixups: true
        })
    })

    it('starts at the first commit', async () => {
        const list = await readRebaseList(inRepository(), { count: 20 })

        expect(list).toMatchObject({ baseHash: null, hasOlder: false })
        expect(list.rows).toHaveLength(5)
    })

    it('refuses a commit that came in through a merge', async () => {
        const hashOfS = repository.hashOfSubject('S')

        await expect(readRebaseList(inRepository(), { oldestHash: hashOfS })).rejects.toThrow(
            "The list can't start at this commit"
        )
        expect(await readRewriteBlock(inRepository(), 'rebase', hashOfS)).toBe('in-merged-branch')
        expect(await readRewriteBlock(inRepository(), 'rebase', repository.hashOfSubject('A'))).toBeNull()
    })

    it('names the branches and tags that have each row, and the branches that can move', async () => {
        repository.git('branch', 'at-b', 'HEAD~1')
        repository.git('tag', '-a', '-m', 'one', 'v1', 'HEAD~3')
        repository.git('config', 'rebase.updateRefs', 'true')
        repository.git('config', 'rebase.autoSquash', 'false')

        const list = await readRebaseList(inRepository(), { count: 3 })

        const [c, b, merge] = list.rows.map((row) => row.hash)
        expect(list.keptBy[c]).toEqual([])
        expect(list.keptBy[b]).toEqual(['at-b'])
        expect(list.keptBy[merge].sort()).toEqual(['at-b'])
        expect(list.movableBranches).toEqual({ [b]: ['at-b'], [repository.hashOfSubject('S')]: ['side'] })
        expect(list).toMatchObject({ movesBranchesByDefault: true, placesFixups: false })
    })

    it('lists the unpushed commits, and says which rows are on the remote', async () => {
        repository.git('remote', 'add', 'origin', remote.path)
        repository.git('push', '-q', 'origin', 'main~1:refs/heads/main')
        repository.git('branch', '-q', '-u', 'origin/main')

        const unpushed = await readRebaseList(inRepository(), { unpushed: true })
        const all = await readRebaseList(inRepository(), { count: 3 })

        expect(subjectsOf(unpushed.rows)).toEqual(['C'])
        expect(all.pushedTo).toBe('origin')
        expect(all.pushedHashes).toEqual(all.rows.slice(1).map((row) => row.hash))

        repository.git('push', '-q', 'origin', 'main')
        expect((await readRebaseList(inRepository(), { unpushed: true })).rows).toHaveLength(5)
    })

    it('lists every commit another branch lacks, marking copies and merges left out', async () => {
        repository.git('config', 'rebase.rebaseMerges', 'no-rebase-cousins')
        repository.git('branch', 'other', 'HEAD~4')
        repository.git('switch', '-q', 'other')
        repository.git('cherry-pick', repository.hashOfSubject('B'))
        repository.git('switch', '-q', 'main')
        repository.git('branch', 'at-c')
        const onto = { kind: 'branch', name: 'other' } as const

        const kept = await readRebaseList(inRepository(), { onto, keepsMerges: null })
        const flat = await readRebaseList(inRepository(), { onto, keepsMerges: false })

        expect(kept).toMatchObject({
            headHash: repository.hashOf('HEAD'),
            baseHash: repository.hashOfSubject('First'),
            onto: { name: 'other', commitHash: repository.hashOf('other') },
            keepsMerges: true,
            hasOlder: false
        })
        expect(kept.rows.map((row) => [row.subject, row.leftOut, row.isAlreadyThere])).toEqual([
            ['C', null, false],
            ['B', null, true],
            ['Merge', null, false],
            ['A', null, false]
        ])
        expect(flat.rows.map((row) => [row.subject, row.leftOut, row.isAlreadyThere])).toEqual([
            ['C', null, false],
            ['B', null, true],
            ['Merge', 'merge', false],
            ['S', null, false],
            ['A', null, false]
        ])
        expect(flat.keptBy[repository.hashOfSubject('S')].sort()).toEqual(['at-c', 'side'])
    })
    it('marks copies the same when older commits are left off', async () => {
        repository.git('branch', 'other', 'HEAD~4')
        repository.git('switch', '-q', 'other')
        repository.git('cherry-pick', repository.hashOfSubject('A'), repository.hashOfSubject('C'))
        repository.git('switch', '-q', 'main')
        const onto = { kind: 'branch', name: 'other' } as const

        const list = await readRebaseList(inRepository(), {
            onto,
            keepsMerges: true,
            oldestHash: repository.hashOfSubject('B')
        })

        expect(list.leftOffCount).toBeGreaterThan(0)
        expect(list.rows.map((row) => [row.subject, row.isAlreadyThere])).toEqual([
            ['C', true],
            ['B', false]
        ])
    })
})
