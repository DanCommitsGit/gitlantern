import { readdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { join, relative } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { UndoOutcome } from '../shared/undo'
import { createMemoryAppDataStore } from './app-data-store'
import {
    commitRequest,
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    type TestRepository
} from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'

describe('undo and redo', () => {
    let repository: TestRepository
    let session: RepositorySession

    function commitFile(path: string, contents: string, message: string): void {
        repository.writeFile(path, contents)
        repository.git('add', '--', path)
        repository.git('commit', '-qm', message)
    }

    function filesOnDisk(folder = repository.path): Record<string, string> {
        const files: Record<string, string> = {}
        for (const entry of readdirSync(folder, { withFileTypes: true })) {
            const path = join(folder, entry.name)
            if (entry.name === '.git') continue
            if (entry.isDirectory()) Object.assign(files, filesOnDisk(path))
            else files[relative(repository.path, path).replaceAll('\\', '/')] = readFileSync(path, 'utf8')
        }
        return files
    }

    function headCommit(): string | null {
        try {
            return repository.git('rev-parse', '--verify', '--quiet', 'HEAD').trim()
        } catch {
            return null
        }
    }

    // Waits until the action's after checkpoint is read. A change made sooner would be included in it.
    async function untilRecorded(): Promise<void> {
        await session.readUndoState()
    }

    // Everything an action can change: where HEAD points, the branches and tags, the index, the files and the stashes.
    function repositoryState(): unknown {
        return {
            head: repository.git('symbolic-ref', '-q', 'HEAD').trim(),
            headCommit: headCommit(),
            refs: repository.git(
                'for-each-ref',
                '--format=%(refname) %(objectname) %(upstream)',
                'refs/heads',
                'refs/tags'
            ),
            index: repository.git('ls-files', '--stage'),
            status: repository.git('status', '--porcelain', '--untracked-files=all'),
            files: filesOnDisk(),
            stashes: repository.git('stash', 'list', '--format=%H %gs')
        }
    }

    async function expectDone(outcome: Promise<UndoOutcome>): Promise<void> {
        const result = await outcome
        expect(result.kind, JSON.stringify(result)).toBe('done')
    }

    // Runs the action, then checks Undo brings back the state before it and Redo the state after it.
    async function expectRoundTrip(action: () => Promise<unknown>, label: string): Promise<void> {
        const before = repositoryState()
        await action()
        const after = repositoryState()
        expect(after).not.toEqual(before)
        expect((await session.readUndoState()).undo?.label).toBe(label)

        await expectDone(session.undo('undo'))
        expect(repositoryState()).toEqual(before)
        expect(await session.readUndoState()).toMatchObject({ undo: null, redo: { label } })

        await expectDone(session.undo('redo'))
        expect(repositoryState()).toEqual(after)
        expect(await session.readUndoState()).toMatchObject({ undo: { label }, redo: null })
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    // main has one commit with notes.txt.
    beforeEach(async () => {
        repository = createTestRepository()
        commitFile('notes.txt', 'start\n', 'Start')
        session = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource: 'installed' }),
            undefined,
            async (absolutePath) => rmSync(absolutePath)
        )
        await session.checkGit()
        await session.open(repository.path)
    })

    afterEach(() => {
        repository.remove()
    })

    it('has nothing to undo or redo at first', async () => {
        expect(await session.readUndoState()).toEqual({ undo: null, redo: null })
        expect(await session.undo('undo')).toEqual({ kind: 'nothing-to-do' })
    })

    it('forgets an action still being recorded when the repository closes', async () => {
        repository.writeFile('notes.txt', 'changed\n')
        await session.stageFiles(['notes.txt'], false)
        session.close()

        expect(await session.readUndoState()).toEqual({ undo: null, redo: null })
    })

    it('takes back a commit and gives back its message', async () => {
        repository.writeFile('notes.txt', 'changed\n')
        repository.git('add', 'notes.txt')
        await expectRoundTrip(
            () => session.commit(commitRequest('Change notes', 'Why')),
            'commit “Change notes”'
        )

        const outcome = await session.undo('undo')
        expect(outcome).toMatchObject({
            kind: 'done',
            commitMessage: { summary: 'Change notes', description: 'Why' },
            records: [{ typedCommand: expect.stringMatching(/^git reset --soft [0-9a-f]{7}$/), exitCode: 0 }]
        })
    })

    it('takes back an amend', async () => {
        repository.writeFile('more.txt', 'more\n')
        repository.git('add', 'more.txt')
        await expectRoundTrip(
            () => session.commit({ ...commitRequest('Start again', ''), amend: true }),
            'amend the last commit'
        )
    })

    it('takes back the first commit in a new repository', async () => {
        repository.remove()
        repository = createTestRepository()
        await session.open(repository.path)
        repository.writeFile('first.txt', 'first\n')
        repository.git('add', 'first.txt')
        await expectRoundTrip(() => session.commit(commitRequest('First', '')), 'commit “First”')
    })

    it('puts back a half-staged file after staging all of it', async () => {
        repository.writeFile('notes.txt', 'staged\n')
        repository.git('add', 'notes.txt')
        repository.writeFile('notes.txt', 'unstaged\n')
        await expectRoundTrip(() => session.stageFiles(['notes.txt'], false), 'stage notes.txt')
    })

    it('puts back the staged part of a file after unstaging it', async () => {
        repository.writeFile('notes.txt', 'staged\n')
        repository.git('add', 'notes.txt')
        repository.writeFile('notes.txt', 'unstaged\n')
        await expectRoundTrip(() => session.unstageFiles(['notes.txt']), 'unstage notes.txt')
    })

    it('brings back restored changes to a tracked file and a new file', async () => {
        repository.writeFile('notes.txt', 'thrown away\n')
        repository.writeFile('folder/new.txt', 'new\n')
        await expectRoundTrip(() => session.restoreFiles(['notes.txt', 'folder/new.txt']), 'restore 2 files')
    })

    it('brings back a restored file with only its name in the index', async () => {
        repository.writeFile('new.txt', 'new\n')
        repository.git('add', '--intent-to-add', '--', 'new.txt')
        await expectRoundTrip(() => session.restoreFiles(['new.txt']), 'restore new.txt')
    })

    it('takes back staging a file with only its name in the index', async () => {
        repository.writeFile('new.txt', 'new\n')
        repository.git('add', '--intent-to-add', '--', 'new.txt')
        await expectRoundTrip(() => session.stageFiles(['new.txt'], false), 'stage new.txt')
    })

    it('refuses to take back staging a file that was deleted afterward', async () => {
        repository.writeFile('new.txt', 'new\n')
        repository.git('add', '--intent-to-add', '--', 'new.txt')
        await session.stageFiles(['new.txt'], false)
        await untilRecorded()
        rmSync(join(repository.path, 'new.txt'))

        expect(await session.undo('undo')).toMatchObject({
            kind: 'refused',
            reason: 'new.txt was changed afterward'
        })
        expect(repository.git('status', '--porcelain')).toBe('AD new.txt\n')
    })

    it('takes back restoring a renamed file that is not staged', async () => {
        renameSync(join(repository.path, 'notes.txt'), join(repository.path, 'renamed.txt'))
        repository.git('add', '--intent-to-add', '--', 'renamed.txt')
        await expectRoundTrip(() => session.restoreFiles(['renamed.txt']), 'restore renamed.txt')
    })

    it('brings back a restored hunk', async () => {
        commitFile('long.txt', 'a\nb\nc\nd\ne\nf\ng\nh\ni\nj\nk\nl\n', 'Long')
        repository.writeFile('long.txt', 'A\nb\nc\nd\ne\nf\ng\nh\ni\nj\nk\nL\n')
        const change = { path: 'long.txt', status: 'M' as const }
        const diff = await session.readDiff(change, false, false, false)
        if (diff.kind !== 'text') throw new Error('Expected a text diff')
        await expectRoundTrip(
            () =>
                session.applyPatch({
                    change,
                    operation: 'restore',
                    hunk: diff.hunks[0],
                    pickedLineIndexes: null
                }),
            'restore hunk in long.txt'
        )
    })

    it('takes back a stashed hunk', async () => {
        repository.writeFile('notes.txt', 'edited\n')
        const change = { path: 'notes.txt', status: 'M' } as const
        const diff = await session.readDiff(change, false, false, false)
        if (diff.kind !== 'text') throw new Error('Expected a text diff')
        await expectRoundTrip(
            () =>
                session.applyPatch({
                    change,
                    operation: 'stash',
                    hunk: diff.hunks[0],
                    pickedLineIndexes: null
                }),
            'stash hunk in notes.txt'
        )
    })

    it('switches back, keeping changes the switch carried', async () => {
        repository.git('switch', '-qc', 'fix')
        commitFile('fix.txt', 'fix\n', 'Fix')
        repository.git('switch', '-q', 'main')
        repository.writeFile('notes.txt', 'local edit\n')
        await expectRoundTrip(() => session.switchBranch({ name: 'fix', isRemote: false }), 'switch to fix')
    })

    it('writes what moved HEAD into the reflog', async () => {
        const newestReflogMessage = (): string =>
            repository.git('log', '-g', '-1', '--format=%gs', 'HEAD').trim()
        repository.git('branch', 'fix')
        await session.switchBranch({ name: 'fix', isRemote: false })

        await expectDone(session.undo('undo'))
        expect(newestReflogMessage()).toBe('undo: moving from fix to main')
        await expectDone(session.undo('redo'))
        expect(newestReflogMessage()).toBe('redo: moving from main to fix')

        const commitHash = repository.git('rev-parse', 'HEAD').trim()
        repository.git('switch', '-q', 'main')
        await session.switchBranch({ name: commitHash, isRemote: false, isCommit: true })
        await expectDone(session.undo('undo'))
        await expectDone(session.undo('redo'))
        expect(newestReflogMessage()).toBe(`redo: moving from main to ${commitHash.slice(0, 7)}`)
    })

    it('takes back a merge commit', async () => {
        repository.git('switch', '-qc', 'fix')
        commitFile('fix.txt', 'fix\n', 'Fix')
        repository.git('switch', '-q', 'main')
        commitFile('main.txt', 'main\n', 'Main')
        await expectRoundTrip(
            () =>
                session.joinBranch({
                    join: 'merge',
                    branchName: 'fix',
                    fastForward: 'allowed',
                    message: 'Merge fix'
                }),
            'merge fix into main'
        )
    })

    it('brings back the changes a hard reset threw away', async () => {
        const startHash = repository.git('rev-parse', 'HEAD').trim()
        commitFile('notes.txt', 'second\n', 'Second')
        repository.writeFile('notes.txt', 'staged\n')
        repository.git('add', 'notes.txt')
        repository.writeFile('notes.txt', 'unstaged\n')
        await expectRoundTrip(
            () => session.resetBranch({ mode: 'hard', commitHash: startHash }),
            `reset main to ${startHash.slice(0, 7)}`
        )
    })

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

    it('takes back a rename', async () => {
        repository.git('branch', 'fix')
        await expectRoundTrip(() => session.renameBranch('fix', 'fixed'), 'rename fix to fixed')
    })

    it('takes back a stash that saved untracked files', async () => {
        repository.writeFile('notes.txt', 'edited\n')
        repository.writeFile('scratch.txt', 'scratch\n')
        const files = ['notes.txt', 'scratch.txt']
        await expectRoundTrip(
            () => session.pushStash({ message: 'half done', files, keepStaged: false }),
            'stash changes'
        )
    })

    it('takes back a stash that left another staged file alone', async () => {
        repository.writeFile('other.txt', 'start\n')
        repository.git('add', 'other.txt')
        repository.git('commit', '-q', '-m', 'Add other')
        repository.writeFile('notes.txt', 'edited\n')
        repository.writeFile('other.txt', 'staged\n')
        repository.git('add', 'other.txt')
        await expectRoundTrip(
            () => session.pushStash({ message: '', files: ['notes.txt'], keepStaged: false }),
            'stash changes'
        )
    })

    it('takes back a stash of some files, one of them ignored', async () => {
        repository.writeFile('.gitignore', 'logs/\n')
        repository.git('add', '.gitignore')
        repository.writeFile('notes.txt', 'edited\n')
        repository.writeFile('logs/today.log', 'log\n')
        await expectRoundTrip(
            () => session.pushStash({ message: '', files: ['notes.txt', 'logs/'], keepStaged: false }),
            'stash changes'
        )
    })

    it('brings back a dropped stash', async () => {
        repository.writeFile('notes.txt', 'edited\n')
        repository.git('stash', 'push', '-q', '-m', 'half done')
        const hash = repository.git('rev-parse', 'stash@{0}').trim()
        await expectRoundTrip(() => session.dropStash({ index: 0, hash }), 'drop stash')
    })

    it('brings back a deleted annotated tag', async () => {
        repository.git('tag', '-a', 'v1', '-m', 'Version 1')
        await expectRoundTrip(() => session.deleteTag('v1', false), 'delete tag v1')
    })

    it('clears what Redo would do once another action runs', async () => {
        repository.writeFile('notes.txt', 'changed\n')
        await session.stageFiles(['notes.txt'], false)
        await expectDone(session.undo('undo'))
        expect((await session.readUndoState()).redo).not.toBeNull()

        repository.writeFile('other.txt', 'other\n')
        await session.stageFiles(['other.txt'], false)

        expect(await session.readUndoState()).toMatchObject({
            undo: { label: 'stage other.txt' },
            redo: null
        })
    })

    it('records nothing for an action that changed nothing', async () => {
        await session.switchBranch({ name: 'missing', isRemote: false })
        expect((await session.readUndoState()).undo).toBeNull()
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

    it('takes back a merge that stopped on a conflict once Continue finishes it', async () => {
        repository.git('switch', '-qc', 'fix')
        commitFile('notes.txt', 'fix\n', 'Fix')
        repository.git('switch', '-q', 'main')
        commitFile('notes.txt', 'main\n', 'Main')
        const before = repositoryState()
        await session.joinBranch({
            join: 'merge',
            branchName: 'fix',
            fastForward: 'allowed',
            message: 'Merge fix'
        })
        repository.writeFile('notes.txt', 'both\n')
        repository.git('add', 'notes.txt')

        await session.continueOperation('Merge fix', '')

        expect((await session.readUndoState()).undo?.label).toBe('merge fix into main')
        await expectDone(session.undo('undo'))
        expect(repositoryState()).toEqual(before)
    })
})
