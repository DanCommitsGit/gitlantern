import { execFileSync } from 'node:child_process'
import { cpSync, rmSync } from 'node:fs'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { DropResult } from '../../shared/rewrite-types'
import { dropCommit } from './drop-commit'
import { readDropPreview } from './drop-preview'
import { includedGit } from './included-git'
import type { Git, GitRepository } from './run-git'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'
import { sedTodoEditor } from './test-todo-editor'

// Drop keeps one git running for its merges when that git can merge trees from its input, as the included git can.
describe.each(['installed', 'included'])('dropping a commit with the %s git', (source) => {
    let repository: TestRepository
    let dropGit: Git
    const copies: string[] = []

    function inRepository(): GitRepository {
        return { ...dropGit, repositoryPath: repository.path }
    }

    function hashOf(revision: string): string {
        return repository.git('rev-parse', revision).trim()
    }

    function commitFile(path: string, contents: string, summary: string): void {
        repository.writeFile(path, contents)
        repository.git('add', path)
        repository.git('commit', '-qm', summary)
    }

    // Ten lines, with the given ones replaced, so changes to different lines merge.
    function lines(replaced: Record<number, string> = {}): string {
        return Array.from({ length: 10 }, (_, index) => `${replaced[index + 1] ?? index + 1}\n`).join('')
    }

    function subjects(): string {
        return repository.git('log', '--topo-order', '--format=%s')
    }

    function fileAt(revision: string, path: string): string {
        return repository.git('show', `${revision}:${path}`)
    }

    function drop(revision: string, movesOtherBranches = false): Promise<DropResult> {
        return dropCommit(inRepository(), {
            commitHash: hashOf(revision),
            headHash: hashOf('HEAD'),
            movesOtherBranches
        })
    }

    // The tree and subjects `git rebase` gives for the same drop, run in a copy of the repository.
    function rebaseResult(revision: string): { tree: string; subjects: string } {
        const droppedHash = hashOf(revision)
        const copy = `${repository.path}-rebase`
        copies.push(copy)
        cpSync(repository.path, copy, { recursive: true })
        const git = (...gitArguments: string[]): string =>
            execFileSync(testGitPath(), ['-C', copy, ...gitArguments], {
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'pipe'],
                env: {
                    ...process.env,
                    GIT_SEQUENCE_EDITOR: sedTodoEditor(copy, `s/^pick ${droppedHash} /drop ${droppedHash} /`)
                }
            })
        const hasParent = repository.git('log', '-1', '--format=%P', droppedHash).trim() !== ''
        git(
            '-c',
            'core.abbrev=no',
            'rebase',
            '-q',
            '-i',
            '--empty=drop',
            '--rebase-merges=no-rebase-cousins',
            hasParent ? `${droppedHash}^` : '--root'
        )
        return {
            tree: git('rev-parse', 'HEAD^{tree}').trim(),
            subjects: git('log', '--topo-order', '--format=%s')
        }
    }

    // The drop needed no rebase, and gave what `git rebase` gives.
    async function expectSameAsRebase(revision: string): Promise<void> {
        const expected = rebaseResult(revision)
        const result = await drop(revision)
        expect(result).toMatchObject({ isStopped: false, record: { exitCode: 0 } })
        expect(result.record.exactCommand).toContain('update-ref')
        expect({ tree: hashOf('HEAD^{tree}'), subjects: subjects() }).toEqual(expected)
        expect(repository.git('status', '--porcelain')).toBe('')
    }

    beforeAll(async () => {
        isolateGitEnvironment()
        dropGit = source === 'included' ? await includedGit(testGitPath()) : { gitPath: testGitPath() }
    })

    beforeEach(() => {
        repository = createTestRepository()
        commitFile('notes.txt', lines(), 'First')
    })

    afterEach(() => {
        repository.remove()
        for (const copy of copies.splice(0)) rmSync(copy, { recursive: true, force: true, maxRetries: 5 })
    })

    it('keeps a change that was reverted and then applied again', async () => {
        commitFile('notes.txt', lines({ 2: 'x' }), 'X')
        commitFile('notes.txt', lines(), 'Revert X')
        commitFile('notes.txt', lines({ 2: 'x' }), 'X again')

        await expectSameAsRebase('HEAD~2')

        expect(fileAt('HEAD', 'notes.txt')).toBe(lines({ 2: 'x' }))
        expect(subjects()).toBe('X again\nFirst\n')
    })

    // Each commit after X changes notes.txt or another file in turn, so some merges build on a tree that wasn't merged.
    it('merges a chain of commits, each onto the tree made before it', async () => {
        commitFile('notes.txt', lines({ 1: 'x' }), 'X')
        const changed: Record<number, string> = { 1: 'x' }
        for (const line of [3, 5, 7]) {
            commitFile(`other${line}.txt`, 'other\n', `Other ${line}`)
            changed[line] = 'later'
            commitFile('notes.txt', lines(changed), `Notes ${line}`)
        }

        await expectSameAsRebase('HEAD~6')

        expect(fileAt('HEAD', 'notes.txt')).toBe(lines({ 3: 'later', 5: 'later', 7: 'later' }))
    })

    it('keeps a change also made on a merged branch', async () => {
        repository.git('switch', '-q', '-c', 'side')
        commitFile('notes.txt', lines({ 2: 'x' }), 'Same change on side')
        commitFile('side.txt', 'side\n', 'Side')
        repository.git('switch', '-q', 'main')
        commitFile('notes.txt', lines({ 2: 'x' }), 'X')
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge side', 'side')

        await expectSameAsRebase('HEAD^1')

        expect(fileAt('HEAD', 'notes.txt')).toBe(lines({ 2: 'x' }))
    })

    it('leaves out the merge of a branch whose only commit is dropped', async () => {
        repository.git('switch', '-q', '-c', 'side')
        commitFile('side.txt', 'side\n', 'X')
        repository.git('switch', '-q', 'main')
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge side', 'side')
        commitFile('after.txt', 'after\n', 'After')

        await expectSameAsRebase('side')

        expect(subjects()).toBe('After\nFirst\n')
    })

    it('drops one of several commits on a merged branch', async () => {
        repository.git('switch', '-q', '-c', 'side')
        commitFile('side.txt', 'x\n', 'X')
        commitFile('more.txt', 'more\n', 'More')
        commitFile('notes.txt', lines({ 9: 'side' }), 'Side notes')
        repository.git('switch', '-q', 'main')
        commitFile('main.txt', 'main\n', 'Main')
        repository.git('merge', '-q', '-m', 'Merge side', 'side')

        await expectSameAsRebase('side~2')

        expect(repository.git('ls-tree', '--name-only', 'HEAD')).toBe('main.txt\nmore.txt\nnotes.txt\n')
        expect(repository.git('log', '-1', '--format=%s', 'HEAD^2')).toBe('Side notes\n')
    })

    // A merge resolved by hand in notes.txt, with other.txt untouched by the conflict.
    function mergeByHand(): void {
        commitFile('other.txt', lines(), 'Other')
        repository.git('switch', '-q', '-c', 'side')
        commitFile('notes.txt', lines({ 5: 'side' }), 'Side')
        repository.git('switch', '-q', 'main')
        commitFile('notes.txt', lines({ 5: 'main' }), 'Main')
    }

    function resolveByHand(): void {
        expect(() => repository.git('merge', '-q', 'side')).toThrow()
        repository.writeFile('notes.txt', lines({ 5: 'resolved by hand' }))
        repository.git('commit', '-qam', 'Merge side')
    }

    it('keeps a merge resolved by hand, dropping a commit on the main line below it', async () => {
        mergeByHand()
        commitFile('other.txt', lines({ 2: 'x' }), 'X')
        resolveByHand()
        commitFile('other.txt', lines({ 2: 'x', 8: 'later' }), 'Later')

        await drop('HEAD~2')

        expect(fileAt('HEAD', 'notes.txt')).toBe(lines({ 5: 'resolved by hand' }))
        expect(fileAt('HEAD', 'other.txt')).toBe(lines({ 8: 'later' }))
        expect(subjects().split('\n').sort()).toEqual(
            ['', 'First', 'Later', 'Main', 'Merge side', 'Other', 'Side'].sort()
        )
        expect(repository.git('status', '--porcelain')).toBe('')
    })

    it('keeps a merge resolved by hand, dropping a commit on the merged branch', async () => {
        mergeByHand()
        repository.git('switch', '-q', 'side')
        commitFile('other.txt', lines({ 2: 'x' }), 'X')
        repository.git('switch', '-q', 'main')
        resolveByHand()

        await drop('side')

        expect(fileAt('HEAD', 'notes.txt')).toBe(lines({ 5: 'resolved by hand' }))
        expect(fileAt('HEAD', 'other.txt')).toBe(lines())
        expect(repository.git('log', '-1', '--format=%s', 'HEAD^2')).toBe('Side\n')
    })

    // X edits a.txt, a merged branch renames a.txt and edits the same line, and the merge keeps X's text by hand.
    it("doesn't keep the dropped change through a hand-resolved rename", async () => {
        commitFile('a.txt', lines(), 'Add a')
        repository.git('switch', '-q', '-c', 'side')
        repository.git('mv', 'a.txt', 'b.txt')
        commitFile('b.txt', lines({ 1: 'side' }), 'Rename')
        repository.git('switch', '-q', 'main')
        commitFile('a.txt', lines({ 1: 'x' }), 'X')
        expect(() => repository.git('merge', '-q', 'side')).toThrow()
        repository.writeFile('b.txt', lines({ 1: 'x' }))
        repository.git('add', 'b.txt')
        repository.git('commit', '-qm', 'Merge side')

        expect((await readDropPreview(inRepository(), hashOf('HEAD^1'))).expectedConflicts).toEqual(['b.txt'])
        expect(await drop('HEAD^1')).toMatchObject({ isStopped: true, hasConflicts: true })

        const offered = repository.git('diff', '--name-only', '--diff-filter=U')
        expect(offered).toBe('b.txt\n')
        expect(repository.git('show', ':2:b.txt')).toBe(lines({ 1: 'side' }))
        expect(repository.git('show', ':3:b.txt')).toBe(lines({ 1: 'x' }))
    })

    // git exits with 1 and lists no file when one side moves a folder's files evenly into two folders and the other
    // adds a file to that folder.
    it('runs git rebase when a change conflicts without naming a file', async () => {
        const body = (name: string): string => lines({ 1: name, 2: name, 3: name, 4: name, 5: name })
        for (const name of ['a', 'b', 'c', 'e', 'new']) repository.writeFile(`d/${name}`, body(name))
        repository.git('add', 'd')
        repository.git('commit', '-qm', 'Add d')
        repository.git('rm', '-q', 'd/new')
        repository.git('commit', '-qm', 'X')
        for (const [name, folder] of [
            ['a', 'x'],
            ['b', 'x'],
            ['c', 'y'],
            ['e', 'y']
        ]) {
            repository.writeFile(`${folder}/.keep-${name}`, '')
            repository.git('mv', `d/${name}`, `${folder}/${name}`)
        }
        repository.git('add', 'x', 'y')
        repository.git('commit', '-qm', 'Split')
        // Split's own change conflicts on the parent without X, and git names no file.
        expect(() =>
            repository.git(
                'merge-tree',
                '--write-tree',
                '--no-messages',
                '--merge-base=HEAD^',
                'HEAD~2',
                'HEAD'
            )
        ).toThrow()
        const headHash = hashOf('HEAD')

        const result = await drop('HEAD~1')

        expect(result.record.exactCommand).toContain(' rebase ')
        expect(result).toMatchObject({ isStopped: true })
        repository.git('rebase', '--abort')
        expect(hashOf('HEAD')).toBe(headHash)
    })

    // git may treat the added file's folder as renamed, so only a three-way merge can tell where the file goes.
    it('asks git where a file added to a renamed folder goes', async () => {
        commitFile('old/one.txt', 'one\n', 'Add old')
        repository.git('mv', 'old', 'new')
        repository.git('commit', '-qm', 'X')
        commitFile('new/two.txt', 'two\n', 'Later')

        expect((await readDropPreview(inRepository(), hashOf('HEAD~1'))).expectedConflicts).not.toEqual([])
    })

    it('asks git about a file going back into a folder that a later commit renames', async () => {
        repository.writeFile('old/one.txt', 'one\n')
        commitFile('old/two.txt', 'two\n', 'Add old')
        repository.git('add', 'old')
        repository.git('commit', '-qm', 'Add one')
        repository.git('mv', 'old/two.txt', 'two.txt')
        repository.git('commit', '-qm', 'X')
        repository.git('mv', 'old', 'new')
        repository.git('commit', '-qm', 'Later')

        expect((await readDropPreview(inRepository(), hashOf('HEAD~1'))).expectedConflicts).not.toEqual([])
    })
})
