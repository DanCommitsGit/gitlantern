import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { tenLines } from './git/test-rebase-repository'
import { commitRequest, isolateGitEnvironment } from './git/test-repository'
import { createStoppedRebase, type StoppedRebase } from './test-stopped-rebase'

describe('squashing remaining commits into the one a rebase stopped at', () => {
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

    it('squashes into the commit at a terminal break, with a typed message', async () => {
        rebase.terminalRebase((todo) => todo.replace('\n', '\nbreak\n'), 'HEAD~4')

        await rebase.save(
            [
                [
                    ['squash', 'B'],
                    ['pick', 'C'],
                    ['squash', 'D']
                ]
            ],
            'A and B'
        )
        await rebase.carryOn()

        expect(rebase.messages()).toEqual(['C\n\nD', 'A and B', 'First'])
        await rebase.expectFinished()
    })

    it.each([
        ['Continue', 'A and B'],
        ['Amend and continue with the text left alone', 'A and B'],
        ['Amend and continue with a typed message', 'Typed']
    ])('commits the squash into an edit stop: %s', async (way, message) => {
        await rebase.startList(['edit', 'A'], ['pick', 'B'], ['pick', 'C'], ['pick', 'D'])
        await rebase.save(
            [
                [
                    ['squash', 'B'],
                    ['pick', 'C'],
                    ['pick', 'D']
                ]
            ],
            'A and B'
        )
        expect((await rebase.session.readRemainingCommits()).stoppedMessage?.summary).toBe('A and B')

        if (way === 'Continue') await rebase.carryOn()
        else {
            const isTyped = message === 'Typed'
            await rebase.session.amendAndContinue({
                ...commitRequest(isTyped ? message : 'A', ''),
                amend: true,
                keepMessage: !isTyped
            })
        }

        expect(rebase.messages()).toEqual(['D', 'C', message, 'First'])
        await rebase.expectFinished()
    })

    it('rebuilds the default squash message from a typed amend', async () => {
        await rebase.startList(['edit', 'A'], ['squash', 'B'], ['pick', 'C'], ['pick', 'D'])

        await rebase.session.amendAndContinue({ ...commitRequest('Typed', ''), amend: true })

        expect(rebase.messages()).toEqual(['D', 'C', 'Typed\n\nB', 'First'])
        await rebase.expectFinished()
    })

    it.each([
        ['continued', ['D', 'C', 'A', 'First']],
        ['skipped', ['A\n\nD', 'First']]
    ])('finishes after a conflicted commit is %s', async (way, expected) => {
        await rebase.stopOnConflict(['pick', 'D'])

        if (way === 'continued') {
            await rebase.carryOn()
        } else {
            await rebase.save([[['squash', 'D']]])
            await rebase.session.skipOperation()
        }

        expect(rebase.messages()).toEqual(expected)
        await rebase.expectFinished()
    })

    it('shows the combined message at a conflict, and what is typed in the commit form wins', async () => {
        await rebase.stopOnConflict(['pick', 'D'])

        await rebase.save([[['squash', 'D']]])
        expect((await rebase.session.readStatus()).operation!.message).toEqual({
            summary: 'C',
            description: 'D'
        })
        await rebase.session.continueOperation('Typed', '')

        expect(rebase.messages()).toEqual(['Typed', 'A', 'First'])
        await rebase.expectFinished()
    })

    it('refuses a skip that would squash into the commit being rebased onto', async () => {
        rebase.repository.git('reset', '-q', '--hard', 'HEAD~4')
        rebase.repository.commitFile('notes.txt', tenLines({ 5: 'b' }), 'B')
        rebase.repository.commitFile('notes.txt', tenLines({ 5: 'c' }), 'C')
        rebase.repository.commitFile('D.txt', 'D\n', 'D')
        await rebase.startList(['drop', 'B'], ['pick', 'C'], ['fixup', 'D'])

        await expect(rebase.session.skipOperation()).rejects.toThrow('the commit being rebased onto')
    })
})

describe.each(['installed', 'included'] as const)(
    'the message of a squash into the stopped commit, on the %s git',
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

        const operationMessage = async (): Promise<unknown> =>
            (await rebase.session.readStatus()).operation!.message

        it.each([
            ['typed in the list', 'Both', { summary: 'Both', description: '' }, 'Both'],
            ["git's default", undefined, { summary: 'C', description: 'D' }, 'C\n\nD']
        ])('is what Continue commits: %s', async (_name, typed, shown, committed) => {
            await rebase.stopOnConflict(['pick', 'D'])
            await rebase.save([[['squash', 'D']]], typed)
            expect(await operationMessage()).toEqual(shown)

            // What an untouched commit form holds.
            await rebase.carryOn()

            expect(rebase.messages()).toEqual([committed, 'A', 'First'])
            await rebase.expectFinished()
        })

        it('is replaced by a text edited after the save', async () => {
            await rebase.stopOnConflict(['pick', 'D'])
            await rebase.save([[['squash', 'D']]], 'Both')

            await rebase.session.continueOperation('Edited', '')

            expect(rebase.messages()).toEqual(['Edited', 'A', 'First'])
            await rebase.expectFinished()
        })

        it("goes back to the stopped commit's message when the squash is taken away again", async () => {
            await rebase.stopOnConflict(['pick', 'D'])
            await rebase.save([[['squash', 'D']]], 'Both')

            await rebase.save([[['pick', 'D']]])
            expect(await operationMessage()).toEqual({ summary: 'C', description: '' })
            await rebase.carryOn()

            expect(rebase.messages()).toEqual(['D', 'C', 'A', 'First'])
            await rebase.expectFinished()
        })

        it('starts from the new message still waiting for the stopped commit', async () => {
            const { repository, session } = rebase
            repository.git('reset', '-q', '--hard', 'HEAD~4')
            repository.commitFile('notes.txt', tenLines({ 5: 'b' }), 'B')
            repository.commitFile('notes.txt', tenLines({ 5: 'c' }), 'C')
            repository.commitFile('D.txt', 'D\n', 'D')
            repository.commitFile('E.txt', 'E\n', 'E')
            await rebase.startList(['drop', 'B'], ['reword', 'C', 'New C'], ['pick', 'D'], ['pick', 'E'])
            repository.writeFile('notes.txt', tenLines({ 5: 'c' }))
            repository.git('add', 'notes.txt')
            const stoppedSummary = async (): Promise<string> =>
                (await session.readRemainingCommits()).stoppedAt.message.summary
            expect(await stoppedSummary()).toBe('New C')

            await rebase.save([
                [
                    ['squash', 'D'],
                    ['pick', 'E']
                ]
            ])
            expect(await operationMessage()).toEqual({ summary: 'New C', description: 'D' })
            // Still what the squash starts from when the list is opened again.
            expect(await stoppedSummary()).toBe('New C')
            expect((await session.readRemainingCommits()).stoppedMessage).toBeNull()
            await rebase.carryOn()

            expect(rebase.messages()[1]).toBe('New C\n\nD')
            await rebase.expectFinished()
        })
    }
)

describe('a squash into a merge that has nothing left to merge in', () => {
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

    it('is refused, as git would squash into the commit before the merge', async () => {
        const { repository, session } = rebase
        repository.git('switch', '-q', '-c', 'side', 'HEAD~1')
        repository.commitFile('S.txt', 'S\n', 'S')
        repository.git('switch', '-q', 'main')
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge', 'side')
        repository.commitFile('E.txt', 'E\n', 'E')
        rebase.terminalRebase((todo) => `break\n${todo}`, '--rebase-merges', 'HEAD~3')
        const read = await session.readRemainingCommits()
        const stretches = read.stretches.map((stretch) =>
            stretch.lines.map((line) => {
                if (line.kind !== 'commit') return line
                const subject = read.rows.find((row) => row.hash === line.commitHash)!.message.summary
                if (subject === 'S') return { ...line, action: 'drop' as const }
                return subject === 'E' ? { ...line, action: 'fixup' as const } : line
            })
        )
        const todo = rebase.todoFile()

        await expect(
            session.saveRemainingCommits({ listId: read.listId, stoppedMessage: null, stretches })
        ).rejects.toThrow('Nothing is left to merge in')
        expect(rebase.todoFile()).toBe(todo)
    })
})

describe('a squash into a merge of a branch the rebase has partly made', () => {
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

    // A side branch of S and T merged into D, then E, with the rebase stopped after the named commit.
    async function stopAfter(subject: string, ...options: string[]): Promise<void> {
        const { repository } = rebase
        repository.git('switch', '-q', '-c', 'side', 'HEAD~1')
        repository.commitFile('S.txt', 'S\n', 'S')
        repository.commitFile('T.txt', 'T\n', 'T')
        repository.git('switch', '-q', 'main')
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge', 'side')
        repository.commitFile('E.txt', 'E\n', 'E')
        const hash = repository.hashOfSubject(subject).slice(0, 7)
        rebase.terminalRebase(
            new Function('todo', `return todo.replace(/^pick ${hash}.*$/m, (line) => line + '\\nbreak')`) as (
                todo: string
            ) => string,
            '--rebase-merges',
            '--force-rebase',
            ...options,
            'HEAD~3'
        )
    }

    it.each(['T', 'D'])('is saved after a stop at %s', async (subject) => {
        const { session } = rebase
        await stopAfter(subject)
        const read = await session.readRemainingCommits()
        const stretches = read.stretches.map((stretch) =>
            stretch.lines.map((line) => {
                if (line.kind !== 'commit') return line
                const row = read.rows.find((found) => found.hash === line.commitHash)!
                return row.message.summary === 'E' ? { ...line, action: 'fixup' as const } : line
            })
        )

        await session.saveRemainingCommits({ listId: read.listId, stoppedMessage: null, stretches })
        await rebase.carryOn()

        expect(rebase.repository.git('log', '-1', '--format=%s').trim()).toBe('Merge')
        expect(rebase.repository.read('E.txt')).toBe('E\n')
        await rebase.expectFinished()
    })

    it('is saved while a commit of that branch is still waiting to be made', async () => {
        const { repository, session } = rebase
        repository.git('switch', '-q', '-c', 'side')
        repository.commitFile('notes.txt', tenLines({ 5: 'x' }), 'X')
        repository.commitFile('notes.txt', tenLines({ 5: 'y' }), 'Y')
        repository.git('switch', '-q', 'main')
        repository.commitFile('M.txt', 'M\n', 'M')
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge', 'side')
        repository.commitFile('E.txt', 'E\n', 'E')
        // Dropping X stops Y, the last commit before the merge, on a conflict.
        const hash = repository.hashOfSubject('X').slice(0, 7)
        rebase.terminalRebase(
            new Function('todo', `return todo.replace(/^pick ${hash}/m, 'drop ${hash}')`) as (
                todo: string
            ) => string,
            '--rebase-merges',
            '--force-rebase',
            'HEAD~3'
        )
        repository.writeFile('notes.txt', tenLines({ 5: 'y' }))
        repository.git('add', 'notes.txt')
        const read = await session.readRemainingCommits()
        const stretches = read.stretches.map((stretch) =>
            stretch.lines.map((line) => {
                if (line.kind !== 'commit') return line
                const row = read.rows.find((found) => found.hash === line.commitHash)!
                return row.message.summary === 'E' ? { ...line, action: 'fixup' as const } : line
            })
        )

        await session.saveRemainingCommits({ listId: read.listId, stoppedMessage: null, stretches })
        await rebase.carryOn()

        expect(repository.git('log', '-1', '--format=%s').trim()).toBe('Merge')
        await rebase.expectFinished()
    })
})

describe.each(['installed', 'included'] as const)(
    'a commit added at an edit stop with a squash waiting, on the %s git',
    (gitSource) => {
        let rebase: StoppedRebase

        beforeAll(() => {
            isolateGitEnvironment()
        })

        beforeEach(async () => {
            rebase = await createStoppedRebase(gitSource)
            await rebase.startList(['edit', 'C'], ['pick', 'D'])
            await rebase.save([[['squash', 'D']]])
        })

        afterEach(() => {
            rebase.repository.remove()
        })

        const commit = async (name: string): Promise<void> => {
            rebase.repository.writeFile(`${name}.txt`, `${name}\n`)
            rebase.repository.git('add', `${name}.txt`)
            await rebase.session.commit(commitRequest(name, ''))
        }

        it('is what the squash goes into', async () => {
            await commit('Extra')

            await rebase.carryOn()

            expect(rebase.messages()).toEqual(['Extra\n\nD', 'C', 'B', 'A', 'First'])
            await rebase.expectFinished()
        })

        it('takes the squash when the stopped commit is split into new ones', async () => {
            rebase.repository.git('reset', '-q', 'HEAD^')
            rebase.repository.git('clean', '-qfd')
            await commit('One')
            await commit('Two')

            await rebase.carryOn()

            expect(rebase.messages()).toEqual(['Two\n\nD', 'One', 'B', 'A', 'First'])
            await rebase.expectFinished()
        })
    }
)

describe.each(['installed', 'included'] as const)(
    'a typed message for a squash of a commit with no changes, on the %s git',
    (gitSource) => {
        let rebase: StoppedRebase

        beforeAll(() => {
            isolateGitEnvironment()
        })

        beforeEach(async () => {
            rebase = await createStoppedRebase(gitSource)
            rebase.repository.git('commit', '-q', '--allow-empty', '-m', 'Empty')
        })

        afterEach(() => {
            rebase.repository.remove()
        })

        it.each(['break', 'edit'])('is committed after a stop at %s', async (stop) => {
            rebase.terminalRebase(
                new Function(
                    'todo',
                    `return todo.replace(/^pick (\\w+) (# )?D$/m, ${
                        stop === 'break' ? "(line) => line + '\\nbreak'" : "'edit $1'"
                    })`
                ) as (todo: string) => string,
                'HEAD~2'
            )

            await rebase.save([[['squash', 'Empty']]], 'Typed')
            await rebase.carryOn()

            expect(rebase.messages()[0]).toBe('Typed')
            await rebase.expectFinished()
        })
    }
)
