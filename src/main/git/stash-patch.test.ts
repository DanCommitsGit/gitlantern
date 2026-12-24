import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { CommandRecord } from '../../shared/command-record'
import type { PatchRequest } from '../../shared/git-actions'
import { readFileDiff } from './file-diff'
import { readRepositoryStatus } from './repository-status'
import { stashPatch } from './stash-patch'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

const LINES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']

describe('stashPatch', () => {
    let repository: TestRepository

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(() => {
        repository = createTestRepository()
        repository.git('config', 'core.autocrlf', 'false')
        write()
        repository.git('add', '.')
        repository.git('commit', '-q', '-m', 'First')
    })

    afterEach(() => {
        repository.remove()
    })

    // The file with these lines changed, numbered from 1.
    function contents(changes: Record<number, string> = {}): string {
        return LINES.map((line, index) => `${changes[index + 1] ?? line}\n`).join('')
    }

    function write(changes: Record<number, string> = {}): void {
        repository.writeFile('a.txt', contents(changes))
    }

    const target = (): { gitPath: string; repositoryPath: string } => ({
        gitPath: testGitPath(),
        repositoryPath: repository.path
    })
    const working = (): string => readFileSync(join(repository.path, 'a.txt'), 'utf8')
    const staged = (): string => repository.git('show', ':a.txt')
    const stashed = (): string => repository.git('show', 'stash@{0}:a.txt')

    // Stashes the first hunk of the file's diff, or the changed lines in it with these texts.
    async function stash(isStaged: boolean, pickedTexts: string[] | null = null): Promise<CommandRecord> {
        const status = await readRepositoryStatus(target())
        const change = (isStaged ? status.staged : status.unstaged)[0]
        const diff = await readFileDiff(target(), change, isStaged, true, false)
        if (diff.kind !== 'text') throw new Error(`Expected a text diff, got ${diff.kind}`)
        const [hunk] = diff.hunks
        const request: PatchRequest = {
            operation: isStaged ? 'stash-staged' : 'stash',
            change,
            hunk,
            pickedLineIndexes:
                pickedTexts === null
                    ? null
                    : hunk.lines.flatMap((line, index) =>
                          line.kind !== 'context' && pickedTexts.includes(line.text) ? [index] : []
                      )
        }
        return stashPatch(target(), request)
    }

    it('moves one hunk into a stash that git can pop', async () => {
        write({ 2: 'two', 11: 'eleven' })

        const record = await stash(false)

        expect(record.exitCode, record.output).toBe(0)
        expect(record.typedCommand).toBe('git stash push --patch -- a.txt')
        expect(working()).toBe(contents({ 11: 'eleven' }))
        expect(stashed()).toBe(contents({ 2: 'two' }))
        expect(repository.git('stash', 'list', '--format=%gs')).toMatch(/^WIP on main: [0-9a-f]+ First\n$/)

        repository.git('checkout', '-q', '--', 'a.txt')
        repository.git('stash', 'pop', '-q')
        expect(working()).toBe(contents({ 2: 'two' }))
    })

    it('takes one added line from beside another', async () => {
        write({ 2: '2\nalpha\nbeta' })

        const record = await stash(false, ['beta'])

        expect(record.exitCode, record.output).toBe(0)
        expect(working()).toBe(contents({ 2: '2\nalpha' }))
        expect(stashed()).toBe(contents({ 2: '2\nbeta' }))
    })

    // Lines 2 and 3 become two and three. `left` is what stays in the file.
    it.each([
        { picked: ['2', 'two'], inStash: '1 two 3 4', left: '1 2 three 4' },
        { picked: ['3', 'three'], inStash: '1 2 three 4', left: '1 two 3 4' },
        { picked: ['two'], inStash: '1 two 2 3 4', left: '1 three 4' },
        { picked: ['3'], inStash: '1 2 4', left: '1 two 3 three 4' }
    ])('keeps lines in order when stashing $picked', async ({ picked, inStash, left }) => {
        const asLines = (text: string): string => `${text.split(' ').join('\n')}\n`
        repository.writeFile('a.txt', asLines('1 2 3 4'))
        repository.git('commit', '-q', '-a', '-m', 'Four lines')

        for (const isStaged of [false, true]) {
            repository.writeFile('a.txt', asLines('1 two three 4'))
            if (isStaged) repository.git('add', '.')

            const record = await stash(isStaged, picked)

            expect(record.exitCode, record.output).toBe(0)
            expect(stashed()).toBe(asLines(inStash))
            expect(working()).toBe(asLines(left))
            expect(staged()).toBe(asLines(isStaged ? left : '1 2 3 4'))
            repository.git('reset', '-q', '--hard')
            repository.git('stash', 'clear')
        }
    })

    it('keeps staged changes elsewhere in the file staged and out of the stash', async () => {
        write({ 11: 'eleven' })
        repository.git('add', '.')
        write({ 2: 'two', 11: 'eleven' })

        const record = await stash(false)

        expect(record.exitCode, record.output).toBe(0)
        expect(working()).toBe(contents({ 11: 'eleven' }))
        expect(staged()).toBe(contents({ 11: 'eleven' }))
        expect(stashed()).toBe(contents({ 2: 'two' }))
    })

    it('makes no stash when the hunk rests on a staged change', async () => {
        write({ 2: 'two' })
        repository.git('add', '.')
        write({ 2: 'two', 3: 'three' })

        await expect(stash(false)).rejects.toThrow('No stash was made')

        expect(working()).toBe(contents({ 2: 'two', 3: 'three' }))
        expect(repository.git('stash', 'list')).toBe('')
    })

    it('moves a staged hunk out of the index and the file', async () => {
        write({ 2: 'two' })
        repository.git('add', '.')
        write({ 2: 'two', 11: 'eleven' })

        const record = await stash(true)

        expect(record.exitCode, record.output).toBe(0)
        expect(staged()).toBe(contents())
        expect(working()).toBe(contents({ 11: 'eleven' }))
        expect(stashed()).toBe(contents({ 2: 'two' }))

        repository.git('checkout', '-q', '--', 'a.txt')
        repository.git('stash', 'pop', '-q', '--index')
        expect(staged()).toBe(contents({ 2: 'two' }))
    })

    it('makes no stash of a staged line that was edited again', async () => {
        write({ 2: 'two' })
        repository.git('add', '.')
        write({ 2: 'TWO' })

        await expect(stash(true)).rejects.toThrow('No stash was made')

        expect(repository.git('stash', 'list')).toBe('')
        expect(staged()).toBe(contents({ 2: 'two' }))
    })
})
