import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { commitRequest, createBareRemote, type TestRepository } from './git/test-repository'
import type { RepositorySession } from './repository-session'
import { setUpUndo } from './test-undo'

describe('undo and redo', () => {
    let repository: TestRepository
    let session: RepositorySession
    const { commitFile, untilRecorded, repositoryState, expectDone, expectRoundTrip } = setUpUndo(
        () => ({ repository, session }),
        (createdRepository, openedSession) => {
            repository = createdRepository
            session = openedSession
        }
    )

    it('brings back a deleted branch and the branch it follows', async () => {
        const remote = createBareRemote()
        try {
            repository.git('remote', 'add', 'origin', remote.path)
            repository.git('switch', '-qc', 'fix')
            commitFile('fix.txt', 'fix\n', 'Fix')
            repository.git('push', '-qu', 'origin', 'fix')
            repository.git('switch', '-q', 'main')
            await expectRoundTrip(() => session.deleteBranch('fix', true, false), 'delete branch fix')
        } finally {
            remote.remove()
        }
    })

    describe('with a remote', () => {
        let remote: { path: string; remove(): void }

        beforeEach(() => {
            remote = createBareRemote()
            repository.git('remote', 'add', 'origin', remote.path)
            repository.git('push', '-qu', 'origin', 'main')
        })

        afterEach(() => {
            remote.remove()
        })

        it('takes back a pull, keeping the fetched remote branch', async () => {
            repository.git('switch', '-qc', 'other')
            commitFile('other.txt', 'other\n', 'Other')
            repository.git('push', '-q', 'origin', 'other:main')
            repository.git('switch', '-q', 'main')
            repository.git('branch', '-qD', 'other')
            await expectRoundTrip(() => session.pull(null), 'pull')
        })

        it('records nothing for a pull git refuses, even one that fetched a tag', async () => {
            repository.git('switch', '-qc', 'other')
            commitFile('other.txt', 'other\n', 'Other')
            repository.git('tag', '-am', 'Release', 'release')
            repository.git('push', '-q', 'origin', 'other:main', 'release')
            repository.git('switch', '-q', 'main')
            repository.git('branch', '-qD', 'other')
            repository.git('tag', '-d', 'release')
            commitFile('main.txt', 'main\n', 'Main')

            const { diverged } = await session.pull(null)

            expect(diverged).toEqual({ remoteBranch: 'origin/main', ahead: 1, behind: 1 })
            expect(repository.git('tag', '--list').trim()).toBe('release')
            expect((await session.readUndoState()).undo).toBeNull()
        })

        describe('with a second remote', () => {
            let backup: { path: string; remove(): void }

            // branch.<name>.remote and .merge, which make the upstream, then branch.<name>.pushRemote and remote.pushDefault.
            function remoteSettings(branchName: string): string[] {
                return [
                    `branch.${branchName}.remote`,
                    `branch.${branchName}.merge`,
                    `branch.${branchName}.pushRemote`,
                    'remote.pushDefault'
                ].map((key) => {
                    try {
                        return repository.git('config', '--local', '--get', key).trim()
                    } catch {
                        return ''
                    }
                })
            }

            beforeEach(() => {
                backup = createBareRemote()
                repository.git('remote', 'add', 'backup', backup.path)
                repository.git('push', '-q', 'backup', 'main')
                repository.git('fetch', '-q', 'backup')
                repository.git('branch', 'other')
            })

            afterEach(() => {
                backup.remove()
            })

            it('takes back changing where a branch pulls from', async () => {
                expect(remoteSettings('main')[0]).toBe('origin')

                await session.setBranchUpstream('main', 'backup/main')
                expect((await session.readUndoState()).undo?.label).toBe('change where main pulls from')
                expect(remoteSettings('main')[0]).toBe('backup')

                await expectDone(session.undo('undo'))
                expect(remoteSettings('main')).toEqual(['origin', 'refs/heads/main', '', ''])
                await expectDone(session.undo('redo'))
                expect(remoteSettings('main')).toEqual(['backup', 'refs/heads/main', '', ''])
            })

            it('takes back giving a branch that follows nothing an upstream', async () => {
                await session.setBranchUpstream('other', 'origin/main')
                expect(remoteSettings('other')[0]).toBe('origin')

                await expectDone(session.undo('undo'))
                expect(remoteSettings('other')).toEqual(['', '', '', ''])
            })

            it('takes back changing where a branch other than the current one pushes', async () => {
                const record = await session.setBranchPushRemote('other', 'backup')
                expect(record).toMatchObject({
                    exitCode: 0,
                    typedCommand: 'git config branch.other.pushRemote backup'
                })
                expect((await session.readUndoState()).undo?.label).toBe('change where other pushes')

                await expectDone(session.undo('undo'))
                expect(remoteSettings('other')).toEqual(['', '', '', ''])
                await expectDone(session.undo('redo'))
                expect(remoteSettings('other')).toEqual(['', '', 'backup', ''])
            })

            it('refuses when the setting was changed afterward', async () => {
                await session.setBranchPushRemote('other', 'backup')
                await untilRecorded()
                repository.git('config', 'branch.other.pushRemote', 'origin')

                expect(await session.undo('undo')).toMatchObject({
                    kind: 'refused',
                    reason: 'where other pushes was changed afterward'
                })
                expect(remoteSettings('other')[2]).toBe('origin')
            })
        })

        it('takes back renaming the current branch, keeping the branch it follows', async () => {
            await expectRoundTrip(() => session.renameBranch('main', 'trunk'), 'rename main to trunk')
        })

        it('creates the branch again, following its remote branch, when switching to a remote branch is redone', async () => {
            repository.git('push', '-q', 'origin', 'main:fix')
            repository.git('fetch', '-q')
            await expectRoundTrip(
                () => session.switchBranch({ name: 'origin/fix', isRemote: true }),
                'switch to origin/fix'
            )
        })
    })

    describe('refuses', () => {
        it('when what the action changed was changed afterward, and clears both lists', async () => {
            repository.writeFile('notes.txt', 'changed\n')
            await session.stageFiles(['notes.txt'], false)
            await untilRecorded()
            repository.writeFile('notes.txt', 'changed again\n')
            repository.git('add', 'notes.txt')
            const before = repositoryState()

            const outcome = await session.undo('undo')

            expect(outcome).toEqual({
                kind: 'refused',
                label: 'stage notes.txt',
                reason: 'the staged changes to notes.txt were changed afterward',
                historyCleared: true
            })
            expect(repositoryState()).toEqual(before)
            expect(await session.readUndoState()).toEqual({ undo: null, redo: null })
        })

        it('to take a commit off a branch whose upstream already has it', async () => {
            const remote = createBareRemote()
            try {
                repository.git('remote', 'add', 'origin', remote.path)
                repository.git('push', '-qu', 'origin', 'main')
                repository.writeFile('notes.txt', 'changed\n')
                repository.git('add', 'notes.txt')
                await session.commit(commitRequest('Change notes', ''))
                await untilRecorded()
                repository.git('push', '-q')

                expect(await session.undo('undo')).toMatchObject({
                    kind: 'refused',
                    reason: 'main would lose commits that are already on origin/main'
                })
            } finally {
                remote.remove()
            }
        })

        it('to write a file where an untracked one now is', async () => {
            repository.git('switch', '-qc', 'fix')
            commitFile('fix.txt', 'fix\n', 'Fix')
            repository.git('switch', '-q', 'main')
            await session.switchBranch({ name: 'fix', isRemote: false })
            await expectDone(session.undo('undo'))
            repository.writeFile('fix.txt', 'mine\n')

            expect(await session.undo('redo')).toMatchObject({
                kind: 'refused',
                reason: 'an untracked fix.txt is in the way'
            })
            expect(readFileSync(join(repository.path, 'fix.txt'), 'utf8')).toBe('mine\n')
        })

        it('while a merge is stopped, keeping the lists', async () => {
            await session.createBranch('other')
            repository.git('switch', '-qc', 'fix')
            commitFile('notes.txt', 'fix\n', 'Fix')
            repository.git('switch', '-q', 'main')
            commitFile('notes.txt', 'main\n', 'Main')
            await session.joinBranch({
                join: 'merge',
                branchName: 'fix',
                fastForward: 'allowed',
                message: 'Merge fix'
            })

            expect(await session.undo('undo')).toEqual({
                kind: 'refused',
                label: 'create branch other',
                reason: 'finish or abort the merge first',
                historyCleared: false
            })
        })
    })
})
