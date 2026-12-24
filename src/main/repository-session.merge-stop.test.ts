import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { RebaseAction } from '../shared/rebase-list'
import { createMemoryAppDataStore } from './app-data-store'
import { createRebaseTestRepository, tenLines, type RebaseTestRepository } from './git/test-rebase-repository'
import { isolateGitEnvironment } from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'

describe.each(['installed', 'included'] as const)(
    'a rebase stopped at a merge, with the %s git',
    (source) => {
        let repository: RebaseTestRepository
        let session: RepositorySession

        beforeAll(() => {
            isolateGitEnvironment()
        })

        // First, Two, then "Merge" of "Side" into "Main", which change the same line. The merge adds HAND.
        beforeEach(async () => {
            repository = createRebaseTestRepository()
            repository.commitFile('notes.txt', tenLines(), 'First')
            repository.commitFile('x', 'two\n', 'Two')
            repository.git('switch', '-q', '-c', 'side')
            repository.commitFile('notes.txt', tenLines({ 5: 'side' }), 'Side')
            repository.git('switch', '-q', 'main')
            repository.commitFile('notes.txt', tenLines({ 5: 'main' }), 'Main')
            expect(() => repository.git('merge', '-q', 'side')).toThrow()
            repository.writeFile('notes.txt', tenLines({ 5: 'resolved' }))
            repository.writeFile('HAND', 'hand\n')
            repository.git('add', '-A')
            repository.git('commit', '-qm', 'Merge')

            session = new RepositorySession(
                createMemoryAppDataStore(),
                createMemorySettingsStore({ gitSource: source })
            )
            await session.checkGit()
            await session.open(repository.path)
        })

        afterEach(() => {
            repository.remove()
        })

        // A new message on Two makes git make the merge again, and the edit line stops the rebase before the merge.
        async function stopBeforeMerge(...after: [RebaseAction, string][]): Promise<void> {
            await session.runRebaseList(
                repository.request([
                    ['reword', 'Two', 'New Two'],
                    ['edit', 'Main'],
                    ['merge', 'Merge'],
                    ...after
                ])
            )
        }

        async function carryOn(): Promise<void> {
            const { operation } = await session.readStatus()
            await session.continueOperation(operation!.message.summary, operation!.message.description)
        }

        function resolve(): void {
            repository.writeFile('notes.txt', tenLines({ 5: 'resolved again' }))
            repository.git('add', 'notes.txt')
        }

        async function expectFinishedWithNewResolution(): Promise<void> {
            expect((await session.readStatus()).operation).toBeNull()
            expect(repository.git('show', 'HEAD:notes.txt')).toContain('resolved again')
            expect(repository.git('show', 'HEAD:HAND')).toBe('hand\n')
        }

        it('asks once when Continue reaches the merge and git finishes it in a terminal', async () => {
            await stopBeforeMerge()
            await carryOn()
            resolve()
            repository.git('-c', 'core.editor=true', 'rebase', '--continue')

            await expectFinishedWithNewResolution()
        })

        it('asks once when a terminal reaches the merge and Continue finishes it', async () => {
            await stopBeforeMerge()
            expect(() => repository.git('rebase', '--continue')).toThrow()
            resolve()
            await carryOn()

            await expectFinishedWithNewResolution()
        })

        // The merge also conflicts in y, but no longer does without "Why".
        it('stops on the conflicts, then on the edits, which can be skipped', async () => {
            repository.git('reset', '-q', '--hard', 'HEAD~1')
            repository.commitFile('y', 'main\n', 'Why')
            repository.git('switch', '-q', 'side')
            repository.commitFile('y', 'side\n', 'Side y')
            repository.git('switch', '-q', 'main')
            expect(() => repository.git('merge', '-q', 'side')).toThrow()
            repository.writeFile('notes.txt', tenLines({ 5: 'resolved' }))
            repository.writeFile('y', 'resolved\n')
            repository.git('add', '-A')
            repository.git('commit', '-qm', 'Merge both')
            await session.runRebaseList(
                repository.request([
                    ['reword', 'Two', 'New Two'],
                    ['edit', 'Main'],
                    ['drop', 'Why'],
                    ['merge', 'Merge both']
                ])
            )
            await carryOn()
            const atConflicts = (await session.readStatus()).operation!
            expect(atConflicts.isAtMergeEdits).toBeUndefined()

            resolve()
            const { summary, description } = atConflicts.message
            expect(await session.continueOperation(summary, description)).toMatchObject({
                hasNewConflicts: true
            })

            expect((await session.readStatus()).operation).toMatchObject({
                isAtMergeEdits: true,
                stoppedAt: { summary: 'Merge both' }
            })
            await session.skipOperation()
            expect((await session.readStatus()).operation).toBeNull()
            expect(repository.subjects()[0]).toBe('Merge both')
            expect(repository.git('show', 'HEAD:y')).toBe('side\n')
            expect(repository.git('show', 'HEAD:notes.txt')).toContain('resolved again')
        })

        it('keeps the hand changes after a terminal commits the merge and the app amends it', async () => {
            await stopBeforeMerge()
            await carryOn()
            resolve()
            repository.git('commit', '-q', '--no-edit')

            const result = await session.amendAndContinue({
                summary: 'Amended merge',
                description: '',
                amend: true,
                keepMessage: false,
                options: []
            })

            expect(result).toMatchObject({ isAmended: true, record: { exitCode: 0 } })
            expect(repository.subjects()[0]).toBe('Amended merge')
            await expectFinishedWithNewResolution()
        })

        // Without "Start", "Added" and "Added on side" share no history, and both add notes.txt.
        async function stopAtMergeOfUnrelatedHistories(): Promise<void> {
            repository.git('switch', '-q', '--orphan', 'fresh')
            repository.commitFile('other', 'other\n', 'Start')
            repository.git('switch', '-q', '-c', 'unrelated')
            repository.commitFile('notes.txt', 'side\n', 'Added on side')
            repository.git('switch', '-q', 'fresh')
            repository.commitFile('notes.txt', 'main\n', 'Added')
            expect(() => repository.git('merge', '-q', 'unrelated')).toThrow()
            repository.writeFile('notes.txt', 'resolved\n')
            repository.writeFile('HAND', 'hand\n')
            repository.git('add', '-A')
            repository.git('commit', '-qm', 'Merge unrelated')
            await session.runRebaseList(
                repository.request([
                    ['drop', 'Start'],
                    ['edit', 'Added'],
                    ['merge', 'Merge unrelated']
                ])
            )
            await carryOn()
            expect((await session.readStatus()).operation?.stoppedAt?.summary).toBe('Merge unrelated')
        }

        it('can abort at a merge whose sides no longer share history', async () => {
            await stopAtMergeOfUnrelatedHistories()

            await session.abortOperation()

            expect((await session.readStatus()).operation).toBeNull()
        })

        it('keeps the hand changes of a merge whose sides no longer share history', async () => {
            await stopAtMergeOfUnrelatedHistories()

            resolve()
            await carryOn()

            await expectFinishedWithNewResolution()
        })

        describe('and skipped there', () => {
            function expectMergeLeftOut(): void {
                expect(repository.subjects()).not.toContain('Merge')
                expect(repository.git('ls-tree', '--name-only', 'HEAD').split('\n')).not.toContain('HAND')
            }

            it.each<[string, [RebaseAction, string][]]>([
                ['with a commit after it', [['pick', 'B']]],
                ['as the last line', []]
            ])('leaves the commit before it alone, %s', async (_which, after) => {
                if (after.length > 0) repository.commitFile('B', 'B\n')
                await stopBeforeMerge(...after)
                await carryOn()

                await session.skipOperation()

                expect((await session.readStatus()).operation).toBeNull()
                expectMergeLeftOut()
                expect(repository.subjects().slice(after.length)).toEqual(['Main', 'New Two', 'First'])
            })

            it('keeps the hand changes when git refuses to skip', async () => {
                await stopBeforeMerge()
                await carryOn()
                repository.writeFile('.git/index.lock', '')

                expect((await session.skipOperation()).record.exitCode).not.toBe(0)

                rmSync(join(repository.path, '.git', 'index.lock'))
                resolve()
                await carryOn()
                await expectFinishedWithNewResolution()
            })

            it('leaves the hand changes out when the next commit cannot be applied', async () => {
                repository.commitFile('B', 'B\n')
                await stopBeforeMerge(['pick', 'B'])
                await carryOn()
                repository.writeFile('B', 'untracked\n')

                await session.skipOperation()

                expect(existsSync(join(repository.path, '.git', 'rebase-merge'))).toBe(true)
                rmSync(join(repository.path, 'B'))
                await carryOn()
                expect((await session.readStatus()).operation).toBeNull()
                expectMergeLeftOut()
                expect(repository.subjects()).toEqual(['B', 'Main', 'New Two', 'First'])
            })
        })
    }
)
