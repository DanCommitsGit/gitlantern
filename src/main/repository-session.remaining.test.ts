import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { tenLines } from './git/test-rebase-repository'
import { isolateGitEnvironment } from './git/test-repository'
import { createStoppedRebase, type StoppedRebase } from './test-stopped-rebase'

describe('the remaining commits of a stopped rebase', () => {
    let rebase: StoppedRebase

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(async () => {
        rebase = await createStoppedRebase()
    })

    afterEach(() => {
        rebase.repository.remove()
    })

    it('reorders, drops and rewords after an edit stop of its own list, showing what was chosen', async () => {
        await rebase.startList(['edit', 'A'], ['pick', 'B'], ['pick', 'C'], ['fixup', 'D'])

        const read = await rebase.session.readRemainingCommits()
        expect(read.stretches).toMatchObject([
            {
                canFoldFirst: true,
                lines: [{ action: 'pick' }, { action: 'pick' }, { action: 'fixup' }]
            }
        ])
        expect(read.stoppedAt.message.summary).toBe('A')
        expect((await rebase.session.readStatus()).operation).toMatchObject({ commitsLeft: 3, stepsDone: 1 })

        await rebase.save([
            [
                ['reword', 'C', 'New C'],
                ['squash', 'D'],
                ['drop', 'B']
            ]
        ])
        expect((await rebase.session.readRemainingCommits()).stretches[0].lines).toMatchObject([
            { action: 'reword', message: { summary: 'New C' } },
            { action: 'squash', message: null },
            { action: 'drop' }
        ])
        expect((await rebase.session.readStatus()).operation).toMatchObject({ commitsLeft: 2, stepsDone: 1 })
        await rebase.carryOn()

        expect(rebase.messages()).toEqual(['New C', 'A', 'First'])
        expect(rebase.repository.read('D.txt')).toBe('D\n')
        await rebase.expectFinished()
    })

    it('changes the list of a terminal rebase at a break, and leaves it without messages when none is needed', async () => {
        rebase.terminalRebase((todo) => todo.replace('\n', '\nbreak\n'), 'HEAD~4')

        await rebase.save([
            [
                ['pick', 'D'],
                ['edit', 'B'],
                ['drop', 'C']
            ]
        ])
        expect(rebase.repository.rebaseFolders()).toEqual([])
        await rebase.carryOn()
        await rebase.carryOn()

        expect(rebase.messages()).toEqual(['B', 'D', 'A', 'First'])
        await rebase.expectFinished()
    })

    it('passes a failed command and keeps a branch with its commit', async () => {
        rebase.repository.git('branch', 'at-c', 'HEAD~1')
        rebase.terminalRebase((todo) => todo.replace(/\n/, '\nexec false\n'), '--update-refs', 'HEAD~4')

        const read = await rebase.session.readRemainingCommits()
        expect(read.stretches[0].lines.map((line) => line.kind)).toEqual(['commit', 'commit', 'commit'])
        await rebase.save([
            [
                ['pick', 'D'],
                ['pick', 'C'],
                ['pick', 'B']
            ]
        ])
        await rebase.carryOn()

        expect(rebase.messages()).toEqual(['B', 'C', 'D', 'A', 'First'])
        expect(rebase.repository.git('log', '-1', '--format=%s', 'at-c').trim()).toBe('C')
        await rebase.expectFinished()
    })

    it('moves a commit ahead of one that could not start', async () => {
        rebase.terminalRebase((todo) => todo.replace('\n', '\nbreak\n'), 'HEAD~4')
        rebase.repository.writeFile('B.txt', 'in the way\n')
        await rebase.session.continueOperation('', '')
        expect((await rebase.session.readStatus()).operation!.pause!.why).toBe('before-commit')

        await rebase.save([
            [
                ['pick', 'C'],
                ['reword', 'B', 'New B'],
                ['pick', 'D']
            ]
        ])
        rebase.repository.git('clean', '-qf')
        await rebase.carryOn()

        expect(rebase.messages()).toEqual(['D', 'New B', 'C', 'A', 'First'])
        await rebase.expectFinished()
    })

    it('reorders and squashes after a conflict in a terminal rebase', async () => {
        rebase.repository.git('reset', '-q', '--hard', 'HEAD~4')
        rebase.repository.commitFile('notes.txt', tenLines({ 5: 'b' }), 'B')
        rebase.repository.commitFile('notes.txt', tenLines({ 5: 'c' }), 'C')
        rebase.repository.commitFile('D.txt', 'D\n', 'D')
        rebase.repository.commitFile('E.txt', 'E\n', 'E')
        rebase.terminalRebase((todo) => todo.replace(/^pick/, 'drop'), 'HEAD~4')
        rebase.repository.writeFile('notes.txt', tenLines({ 5: 'c' }))
        rebase.repository.git('add', 'notes.txt')

        await rebase.save([
            [
                ['pick', 'E'],
                ['squash', 'D']
            ]
        ])
        await rebase.carryOn()

        expect(rebase.messages()).toEqual(['E\n\nD', 'C', 'First'])
        await rebase.expectFinished()
    })

    it('keeps the message of a squashed commit that changes nothing', async () => {
        rebase.repository.git('commit', '-q', '--allow-empty', '-m', 'Empty')
        await rebase.startList(['edit', 'A'], ['pick', 'B'], ['pick', 'C'], ['pick', 'D'], ['pick', 'Empty'])

        await rebase.save([
            [
                ['pick', 'B'],
                ['pick', 'C'],
                ['pick', 'D'],
                ['squash', 'Empty']
            ]
        ])
        await rebase.carryOn()

        expect(rebase.messages()).toEqual(['D\n\nEmpty', 'C', 'B', 'A', 'First'])
        await rebase.expectFinished()
    })

    it('finishes with every remaining commit dropped', async () => {
        await rebase.startList(['edit', 'A'], ['pick', 'B'], ['pick', 'C'], ['pick', 'D'])

        await rebase.save([
            [
                ['drop', 'B'],
                ['drop', 'C'],
                ['drop', 'D']
            ]
        ])
        await rebase.carryOn()

        expect(rebase.messages()).toEqual(['A', 'First'])
        await rebase.expectFinished()
    })

    it('leaves Abort putting everything back, and refuses a list the rebase has moved past', async () => {
        const headBefore = rebase.repository.hashOf('HEAD')
        await rebase.startList(['edit', 'A'], ['edit', 'B'], ['pick', 'C'], ['pick', 'D'])
        const stale = await rebase.session.readRemainingCommits()
        await rebase.save([
            [
                ['pick', 'B'],
                ['reword', 'D', 'New D'],
                ['pick', 'C']
            ]
        ])
        expect((await rebase.session.readStatus()).operation).toMatchObject({ hasEarlierWork: false })

        await expect(
            rebase.session.saveRemainingCommits(
                rebase.changed(stale, [
                    [
                        ['pick', 'B'],
                        ['pick', 'C'],
                        ['pick', 'D']
                    ]
                ])
            )
        ).rejects.toThrow('This list is out of date')
        await rebase.session.abortOperation()

        expect(rebase.repository.hashOf('HEAD')).toBe(headBefore)
        await rebase.expectFinished()
    })

    it('keeps the lines of a rebase with merges in their stretches', async () => {
        rebase.repository.git('switch', '-q', '-c', 'side', 'HEAD~2')
        rebase.repository.commitFile('S.txt', 'S\n', 'S')
        rebase.repository.commitFile('T.txt', 'T\n', 'T')
        rebase.repository.git('switch', '-q', 'main')
        rebase.repository.git('merge', '-q', '--no-ff', '-m', 'Merge', 'side')
        rebase.repository.commitFile('E.txt', 'E\n', 'E')
        rebase.terminalRebase(
            (todo) => todo.replace(/^pick .*$/m, (line) => `${line}\nbreak`),
            '--rebase-merges',
            'HEAD~5'
        )
        const before = rebase.todoFile()
        const read = await rebase.session.readRemainingCommits()

        await rebase.session.saveRemainingCommits({
            listId: read.listId,
            stoppedMessage: null,
            stretches: read.stretches.map((stretch) => stretch.lines)
        })
        const withoutComments = (text: string): string[] =>
            text.split('\n').filter((line) => line !== '' && !line.startsWith('#'))
        const words = (text: string): string[] =>
            withoutComments(text).map((line) => line.split(' ').slice(0, 2).join(' '))
        expect(words(rebase.todoFile())).toEqual(words(before))

        const stretches = read.stretches.map((stretch) =>
            [...stretch.lines].reverse().sort((line) => (line.kind === 'merge' ? -1 : 0))
        )
        await rebase.session.saveRemainingCommits({
            listId: (await rebase.session.readRemainingCommits()).listId,
            stoppedMessage: null,
            stretches
        })
        await rebase.carryOn()

        // Newest first. Each side of the merge is in the reverse of its old order: main had C then D, and the side
        // branch S then T.
        expect(rebase.repository.subjects()).toEqual(['E', 'Merge', 'S', 'T', 'C', 'D', 'B', 'A', 'First'])
        await rebase.expectFinished()
    })
})

describe.each(['installed', 'included'] as const)(
    'saving a list from a terminal, on the %s git',
    (gitSource) => {
        let rebase: StoppedRebase

        beforeAll(() => {
            isolateGitEnvironment()
        })

        beforeEach(async () => {
            rebase = await createStoppedRebase(gitSource)
        })

        afterEach(() => {
            rebase.repository.remove()
        })

        it('keeps the list and its files when git rejects the new one', async () => {
            rebase.terminalRebase((todo) => `break\n${todo}`, 'HEAD~2')
            const rebaseFolder = join(rebase.repository.path, '.git', 'rebase-merge')
            writeFileSync(join(rebaseFolder, 'git-rebase-todo'), `${rebase.todoFile()}foo bar\n`)
            const todo = rebase.todoFile()
            const files = readdirSync(rebaseFolder)

            await expect(
                rebase.save([
                    [
                        ['pick', 'C'],
                        ['squash', 'D']
                    ]
                ])
            ).rejects.toThrow()

            expect(rebase.todoFile()).toBe(todo)
            expect(readdirSync(rebaseFolder)).toEqual(files)
            expect(existsSync(join(rebase.repository.path, '.git', 'gitlantern-rebase'))).toBe(false)
        })

        it('puts back the earlier list and messages when git rejects a second save', async () => {
            rebase.terminalRebase((todo) => `break\n${todo}`, 'HEAD~2')
            await rebase.save([
                [
                    ['pick', 'C'],
                    ['reword', 'D', 'New D']
                ]
            ])
            const gitFolder = join(rebase.repository.path, '.git')
            const todoPath = join(gitFolder, 'rebase-merge', 'git-rebase-todo')
            writeFileSync(todoPath, `${rebase.todoFile()}foo bar\n`)
            const contents = (): string[] => {
                const folder = join(gitFolder, 'gitlantern-rebase')
                return [
                    rebase.todoFile(),
                    readFileSync(join(gitFolder, 'rebase-merge', 'gitlantern'), 'utf8'),
                    ...readdirSync(folder, { recursive: true, encoding: 'utf8' })
                        .sort()
                        .map((path) =>
                            statSync(join(folder, path)).isDirectory()
                                ? path
                                : `${path}: ${readFileSync(join(folder, path), 'utf8')}`
                        )
                ]
            }
            const before = contents()
            const read = await rebase.session.readRemainingCommits()

            await expect(
                rebase.session.saveRemainingCommits({
                    listId: read.listId,
                    stoppedMessage: null,
                    stretches: read.stretches.map((stretch) =>
                        stretch.lines.map((line) =>
                            line.kind === 'commit'
                                ? { ...line, message: null, action: 'drop' as const }
                                : line
                        )
                    )
                })
            ).rejects.toThrow()

            expect(contents()).toEqual(before)
        })

        it.each([
            ['-C', ['pick', 'C'], 'D'],
            ['-c', ['pick', 'C'], 'D'],
            ['-C', ['reword', 'C', 'New C'], 'New C'],
            ['-c', ['reword', 'C', 'New C'], 'New C']
        ] as const)(
            'gives a commit with a fixup %s the right message: %j',
            async (option, commit, message) => {
                rebase.terminalRebase(
                    new Function(
                        'todo',
                        `return 'break\\n' + todo.replace(/^pick (\\w+) (# )?D$/m, 'fixup ${option} $1')`
                    ) as (todo: string) => string,
                    'HEAD~4'
                )
                await rebase.save([[['pick', 'A'], ['squash', 'B'], [...commit], ['fixup', 'D']]])

                await rebase.carryOn()

                expect(rebase.messages()).toEqual([message, 'A\n\nB', 'First'])
                await rebase.expectFinished()
            }
        )
    }
)

// The expected messages are what `git rebase -i` gives for the same finished list.
describe.each(['installed', 'included'] as const)(
    'a fixup -C from a terminal list, on the %s git',
    (gitSource) => {
        let rebase: StoppedRebase

        beforeAll(() => {
            isolateGitEnvironment()
        })

        beforeEach(async () => {
            rebase = await createStoppedRebase(gitSource)
            rebase.repository.commitFile('E.txt', 'E\n', 'E')
        })

        afterEach(() => {
            rebase.repository.remove()
        })

        // git's list with a break before B, C and then "fixup -C D" or "fixup -c D".
        function stopWithFixup(option: string): void {
            rebase.terminalRebase(
                new Function(
                    'todo',
                    `return 'break\\n' + todo.replace(/^pick (\\w+) (# )?D$/m, 'fixup ${option} $1')`
                ) as (todo: string) => string,
                'HEAD~4'
            )
        }

        it.each(['-C', '-c'])('gives no message once a fixup %s line is dropped', async (option) => {
            stopWithFixup(option)

            await rebase.save([
                [
                    ['pick', 'B'],
                    ['pick', 'C'],
                    ['drop', 'D'],
                    ['squash', 'E']
                ]
            ])
            await rebase.carryOn()

            expect(rebase.messages()).toEqual(['C\n\nE', 'B', 'A', 'First'])
            await rebase.expectFinished()
        })

        it('adds its message once it is changed to a squash', async () => {
            stopWithFixup('-C')

            await rebase.save([
                [
                    ['pick', 'B'],
                    ['pick', 'C'],
                    ['squash', 'D'],
                    ['pick', 'E']
                ]
            ])
            await rebase.carryOn()

            expect(rebase.messages()).toEqual(['E', 'C\n\nD', 'B', 'A', 'First'])
            await rebase.expectFinished()
        })

        it('adds its message after a squash before it', async () => {
            stopWithFixup('-C')

            await rebase.save([
                [
                    ['pick', 'B'],
                    ['pick', 'C'],
                    ['squash', 'E'],
                    ['fixup', 'D']
                ]
            ])
            await rebase.carryOn()

            expect(rebase.messages()).toEqual(['C\n\nE\n\nD', 'B', 'A', 'First'])
            await rebase.expectFinished()
        })

        it('keeps the message it gives a commit the rebase stopped to edit', async () => {
            rebase.terminalRebase(
                new Function(
                    'todo',
                    `return todo.replace(/^pick (\\w+) (# )?C$/m, 'edit $1').replace(/^pick (\\w+) (# )?D$/m, 'fixup -C $1').replace(/^pick (\\w+) (# )?E$/m, 'squash $1')`
                ) as (todo: string) => string,
                'HEAD~3'
            )
            const read = await rebase.session.readRemainingCommits()
            expect(read.stoppedMessage).toBeNull()

            await rebase.save([
                [
                    ['fixup', 'D'],
                    ['squash', 'E']
                ]
            ])
            await rebase.carryOn()

            expect(rebase.messages()).toEqual(['D\n\nE', 'B', 'A', 'First'])
            await rebase.expectFinished()
        })
    }
)

describe.each(['installed', 'included'] as const)(
    'dropping every remaining commit, on the %s git',
    (gitSource) => {
        let rebase: StoppedRebase

        beforeAll(() => {
            isolateGitEnvironment()
        })

        beforeEach(async () => {
            rebase = await createStoppedRebase(gitSource)
            await rebase.startList(['edit', 'B'], ['pick', 'C'], ['pick', 'D'])
            await rebase.save([
                [
                    ['drop', 'C'],
                    ['drop', 'D']
                ]
            ])
        })

        afterEach(() => {
            rebase.repository.remove()
        })

        const operation = async (): Promise<unknown> => (await rebase.session.readStatus()).operation

        it('can be taken back', async () => {
            expect(await operation()).toMatchObject({ commitsLeft: 0, hasRemainingCommits: true })

            await rebase.save([
                [
                    ['pick', 'C'],
                    ['drop', 'D']
                ]
            ])
            await rebase.carryOn()

            expect(rebase.messages()).toEqual(['C', 'B', 'A', 'First'])
            await rebase.expectFinished()
        })

        it('finishes the rebase on Continue', async () => {
            await rebase.carryOn()

            expect(rebase.messages()).toEqual(['B', 'A', 'First'])
            await rebase.expectFinished()
        })
    }
)
