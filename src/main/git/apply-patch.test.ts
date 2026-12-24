import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { ApplyOperation } from '../../shared/git-actions'
import type { DiffHunk, FileChange } from '../../shared/repository-types'
import { applyPatch } from './apply-patch'
import { readFileDiff } from './file-diff'
import { readRepositoryStatus } from './repository-status'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('applyPatch', () => {
    let repository: TestRepository
    let gitPath: string

    const gitRepository = (): { gitPath: string; repositoryPath: string } => ({
        gitPath,
        repositoryPath: repository.path
    })

    function commitFile(path: string, contents: string): void {
        repository.writeFile(path, contents)
        repository.git('add', '--', path)
        repository.git('commit', '-qm', `Add ${path}`)
    }

    const stagedContents = (path: string): string => repository.git('show', `:${path}`)
    const workingContents = (path: string): string => readFileSync(join(repository.path, path), 'utf8')

    async function changeOf(path: string, staged: boolean): Promise<FileChange> {
        const status = await readRepositoryStatus(gitRepository())
        const change = (staged ? status.staged : status.unstaged).find((candidate) => candidate.path === path)
        if (change === undefined) throw new Error(`${path} has no ${staged ? 'staged' : 'unstaged'} changes`)
        return change
    }

    async function hunksOf(change: FileChange, staged: boolean): Promise<DiffHunk[]> {
        const diff = await readFileDiff(gitRepository(), change, staged, true, false)
        if (diff.kind !== 'text') throw new Error(`Expected a text diff, got ${diff.kind}`)
        return diff.hunks
    }

    // Applies hunk `hunkIndex` of the file's diff, or the lines whose text is in `pickedTexts`.
    async function apply(
        path: string,
        operation: ApplyOperation,
        hunkIndex: number,
        pickedTexts: string[] | null = null
    ): Promise<void> {
        const staged = operation === 'unstage'
        const change = await changeOf(path, staged)
        const hunk = (await hunksOf(change, staged))[hunkIndex]
        const pickedLineIndexes =
            pickedTexts === null
                ? null
                : hunk.lines.flatMap((line, index) =>
                      line.kind !== 'context' && pickedTexts.includes(line.text) ? [index] : []
                  )
        const record = await applyPatch(gitRepository(), { change, operation, hunk, pickedLineIndexes })
        expect(record.exitCode, record.output).toBe(0)
    }

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    beforeEach(() => {
        repository = createTestRepository()
    })

    afterEach(() => {
        repository.remove()
    })

    const LINES = Array.from({ length: 20 }, (_, index) => `line ${index + 1}`)
    const withLines = (lines: string[]): string => `${lines.join('\n')}\n`

    it('stages, unstages and restores one hunk of several', async () => {
        commitFile('a.txt', withLines(LINES))
        const changed = LINES.map((line, index) => (index === 1 || index === 17 ? `${line} changed` : line))
        repository.writeFile('a.txt', withLines(changed))

        await apply('a.txt', 'stage', 1)
        expect(stagedContents('a.txt')).toBe(
            withLines(LINES.map((line, index) => (index === 17 ? `${line} changed` : line)))
        )

        await apply('a.txt', 'unstage', 0)
        expect(stagedContents('a.txt')).toBe(withLines(LINES))

        await apply('a.txt', 'restore', 0)
        expect(workingContents('a.txt')).toBe(
            withLines(LINES.map((line, index) => (index === 17 ? `${line} changed` : line)))
        )
    })

    it('stages, unstages and restores single lines', async () => {
        commitFile('a.txt', 'a\nb\nc\n')
        repository.writeFile('a.txt', 'a\nB\nnew\nc\n')

        await apply('a.txt', 'stage', 0, ['new'])
        expect(stagedContents('a.txt')).toBe('a\nb\nnew\nc\n')

        await apply('a.txt', 'stage', 0, ['b'])
        expect(stagedContents('a.txt')).toBe('a\nnew\nc\n')

        await apply('a.txt', 'unstage', 0, ['new'])
        expect(stagedContents('a.txt')).toBe('a\nc\n')

        await apply('a.txt', 'restore', 0, ['new'])
        expect(workingContents('a.txt')).toBe('a\nB\nc\n')
    })

    it('keeps a later new line below the unpicked lines', async () => {
        commitFile('a.txt', withLines(['1', '2', '3']))
        repository.writeFile('a.txt', withLines(['one', 'x', 'two', 'three']))

        await apply('a.txt', 'stage', 0, ['1', 'one', 'three'])

        expect(stagedContents('a.txt')).toBe(withLines(['one', '2', '3', 'three']))
    })

    // Lines 2 and 3 become two and three, so each old line has a new one in the same position.
    it.each([
        { picked: ['2', 'two'], staged: '1 two 3 4', unstaged: '1 2 three 4' },
        { picked: ['3', 'three'], staged: '1 2 three 4', unstaged: '1 two 3 4' },
        { picked: ['two'], staged: '1 two 2 3 4', unstaged: '1 three 4' },
        { picked: ['3'], staged: '1 2 4', unstaged: '1 two 3 three 4' }
    ])('keeps lines in order when $picked is picked', async ({ picked, staged, unstaged }) => {
        const asLines = (text: string): string => withLines(text.split(' '))
        commitFile('a.txt', asLines('1 2 3 4'))
        repository.writeFile('a.txt', asLines('1 two three 4'))

        await apply('a.txt', 'stage', 0, picked)
        expect(stagedContents('a.txt')).toBe(asLines(staged))

        repository.git('add', '--', 'a.txt')
        await apply('a.txt', 'unstage', 0, picked)
        expect(stagedContents('a.txt')).toBe(asLines(unstaged))

        repository.git('reset', '-q')
        await apply('a.txt', 'restore', 0, picked)
        expect(workingContents('a.txt')).toBe(asLines(unstaged))
    })

    it('keeps lines in order in a change with more new lines than old', async () => {
        const committed = withLines(['total', 'save', 'end'])
        const edited = withLines(['total with tax', 'log', 'save for user', 'end'])
        const picked = ['save', 'save for user']
        const partlyReverted = withLines(['total with tax', 'log', 'save', 'end'])
        commitFile('a.txt', committed)
        repository.writeFile('a.txt', edited)

        await apply('a.txt', 'stage', 0, picked)
        expect(stagedContents('a.txt')).toBe(withLines(['total', 'save for user', 'end']))

        repository.git('add', '--', 'a.txt')
        await apply('a.txt', 'unstage', 0, picked)
        expect(stagedContents('a.txt')).toBe(partlyReverted)

        repository.git('reset', '-q')
        await apply('a.txt', 'restore', 0, picked)
        expect(workingContents('a.txt')).toBe(partlyReverted)
    })

    it('keeps lines in order when the last lines have no line break', async () => {
        commitFile('a.txt', '1\n2\n3')
        repository.writeFile('a.txt', '1\ntwo\nthree')

        await apply('a.txt', 'stage', 0, ['two'])
        expect(stagedContents('a.txt')).toBe('1\ntwo\n2\n3')

        repository.git('reset', '-q')
        await apply('a.txt', 'restore', 0, ['3'])
        expect(workingContents('a.txt')).toBe('1\ntwo\n3\nthree')
    })

    it('stages lines of a file with Windows line endings', async () => {
        commitFile('a.txt', 'a\r\nb\r\n')
        repository.writeFile('a.txt', 'a\r\nb\r\nc\r\nd\r\n')

        await apply('a.txt', 'stage', 0, ['d'])
        expect(stagedContents('a.txt')).toBe('a\r\nb\r\nd\r\n')
    })

    it('keeps CRLF in the working file and LF in the index with core.autocrlf', async () => {
        repository.git('config', 'core.autocrlf', 'true')
        commitFile('a.txt', 'a\nb\n')
        rmSync(join(repository.path, 'a.txt'))
        repository.git('checkout', '--', 'a.txt')
        repository.writeFile('a.txt', 'a\r\nb\r\nc\r\nd\r\n')

        await apply('a.txt', 'stage', 0, ['c'])
        expect(stagedContents('a.txt')).toBe('a\nb\nc\n')

        await apply('a.txt', 'restore', 0, ['d'])
        expect(workingContents('a.txt')).toBe('a\r\nb\r\nc\r\n')
    })

    it('stages lines after a last line that had no line break', async () => {
        commitFile('a.txt', 'a\nlast')
        repository.writeFile('a.txt', 'a\nlast\none\ntwo')

        await apply('a.txt', 'stage', 0, ['one'])
        expect(stagedContents('a.txt')).toBe('a\nlast\none\n')

        await apply('a.txt', 'restore', 0, ['two'])
        expect(workingContents('a.txt')).toBe('a\nlast\none\n')
    })

    it('stages some lines of a new file, and unstages them', async () => {
        commitFile('other.txt', 'x\n')
        repository.writeFile('new file.txt', 'a\nb\nc\n')

        await apply('new file.txt', 'stage', 0, ['a', 'c'])
        expect(stagedContents('new file.txt')).toBe('a\nc\n')

        await apply('new file.txt', 'unstage', 0, ['c'])
        expect(stagedContents('new file.txt')).toBe('a\n')

        await apply('new file.txt', 'unstage', 0)
        expect(repository.git('ls-files', '--', 'new file.txt')).toBe('')
    })

    it('stages part of a deletion without deleting the file, then the rest', async () => {
        commitFile('ünïcode.txt', 'a\nb\nc\n')
        rmSync(join(repository.path, 'ünïcode.txt'))

        await apply('ünïcode.txt', 'stage', 0, ['b'])
        expect(stagedContents('ünïcode.txt')).toBe('a\nc\n')

        await apply('ünïcode.txt', 'stage', 0)
        expect(repository.git('ls-files', '--', 'ünïcode.txt')).toBe('')
    })

    it('restores some lines of a deleted file', async () => {
        commitFile('a.txt', 'a\nb\nc\n')
        rmSync(join(repository.path, 'a.txt'))

        await apply('a.txt', 'restore', 0, ['b'])
        expect(workingContents('a.txt')).toBe('b\n')
    })

    it('unstages a hunk of a renamed file and keeps the rename', async () => {
        commitFile('old.txt', withLines(LINES))
        repository.git('mv', 'old.txt', 'new.txt')
        repository.writeFile('new.txt', withLines([...LINES, 'added']))
        repository.git('add', '--', 'new.txt')

        await apply('new.txt', 'unstage', 0)
        expect(stagedContents('new.txt')).toBe(withLines(LINES))
        expect(repository.git('ls-files')).toBe('new.txt\n')
    })

    it('refuses a hunk that is no longer in the diff', async () => {
        commitFile('a.txt', 'a\n')
        repository.writeFile('a.txt', 'b\n')
        const change = await changeOf('a.txt', false)
        const hunk = (await hunksOf(change, false))[0]
        repository.writeFile('a.txt', 'c\n')

        await expect(
            applyPatch(gitRepository(), { change, operation: 'stage', hunk, pickedLineIndexes: null })
        ).rejects.toThrow('a.txt changed since its diff was shown')
        expect(stagedContents('a.txt')).toBe('a\n')
    })
})
