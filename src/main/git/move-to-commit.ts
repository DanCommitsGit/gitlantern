import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { popStashAction, stashAction, type GitAction } from '../../shared/git-actions'
import type { CommandRecord } from '../../shared/command-record'
import { withoutNamesInIndex } from './names-in-index'
import { runAction } from './run-action'
import { readGitOutput, runGit, type GitRepository } from './run-git'
import { readStashTip } from './stashes'

// Two-tree read-tree changes only the files that differ, and keeps other staged and unstaged changes.
function readTreeArguments(from: string, to: string): string[] {
    return ['read-tree', '-m', '-u', from, to]
}

async function refreshIndex(repository: GitRepository): Promise<void> {
    await runGit({ ...repository, gitArguments: ['update-index', '-q', '--refresh'] })
}

// Whether a file git doesn't track is where `to` would write one.
async function isUntrackedInTheWay(repository: GitRepository, from: string, to: string): Promise<boolean> {
    const added = await readGitOutput(repository, [
        'diff-tree',
        '-r',
        '-z',
        '--no-renames',
        '--name-only',
        '--diff-filter=A',
        from,
        to
    ])
    const paths = added.split('\0').filter((path) => path !== '')
    const onDisk = paths.filter((path) => existsSync(resolve(repository.repositoryPath, path)))
    if (onDisk.length === 0) return false
    const untracked = await readGitOutput(repository, [
        '--literal-pathspecs',
        'ls-files',
        '-z',
        '--others',
        '--',
        ...onDisk
    ])
    return untracked !== ''
}

/** Whether moving the files from one tree to another takes stashing the uncommitted changes first. */
export async function needsStash(repository: GitRepository, from: string, to: string): Promise<boolean> {
    await refreshIndex(repository)
    const trial = await runGit({
        ...repository,
        gitArguments: ['read-tree', '--dry-run', ...readTreeArguments(from, to).slice(1)]
    })
    return trial.exitCode !== 0 && !(await isUntrackedInTheWay(repository, from, to))
}

export interface Move {
    record: CommandRecord
    hasMoved: boolean
    // The stashed changes couldn't all be put back, so git kept the stash.
    hasStashConflict: boolean
}

/**
 * Brings the index and the files from HEAD to `newHeadHash` and then runs `moveRefs`, stashing uncommitted changes
 * around that when they are in the way. Nothing changes when git or an untracked file refuses.
 */
export async function moveToCommit(
    repository: GitRepository,
    {
        oldHeadHash,
        newHeadHash,
        typedArguments,
        moveRefs
    }: { oldHeadHash: string; newHeadHash: string; typedArguments: string[]; moveRefs: GitAction }
): Promise<Move> {
    const readTree = (from: string, to: string): Promise<CommandRecord> =>
        runAction(repository, {
            typedArguments,
            gitArguments: readTreeArguments(from, to),
            differsFromTyped: true
        })
    const refused = (record: CommandRecord): Move => ({ record, hasMoved: false, hasStashConflict: false })

    // Moves the refs once the files are at the new commit, or puts the files back.
    const finishMove = async (moved: CommandRecord): Promise<CommandRecord> => {
        if (moved.exitCode !== 0) return moved
        const record = await runAction(repository, moveRefs)
        if (record.exitCode !== 0) await readTree(newHeadHash, oldHeadHash)
        return record
    }

    await refreshIndex(repository)
    const moved = await readTree(oldHeadHash, newHeadHash)
    if (moved.exitCode === 0) {
        const record = await finishMove(moved)
        return { record, hasMoved: record.exitCode === 0, hasStashConflict: false }
    }
    if (await isUntrackedInTheWay(repository, oldHeadHash, newHeadHash)) return refused(moved)

    return withoutNamesInIndex(repository, async () => {
        const tipBefore = await readStashTip(repository)
        const stashed = await runAction(repository, stashAction('', false))
        if (stashed.exitCode !== 0) return refused(stashed)
        const stashHash = await readStashTip(repository)
        // With nothing to save, git makes no stash, and popping would apply an older one.
        if (stashHash === tipBefore) return refused(moved)

        const record = await finishMove(await readTree(oldHeadHash, newHeadHash))
        const restored = await runAction(repository, {
            typedArguments: ['stash', 'pop', '--index'],
            gitArguments: ['stash', 'pop', '--index']
        })
        if (restored.exitCode !== 0) await runAction(repository, popStashAction())
        return {
            record,
            hasMoved: record.exitCode === 0,
            hasStashConflict: (await readStashTip(repository)) === stashHash
        }
    })
}
