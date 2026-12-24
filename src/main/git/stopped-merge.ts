// A stop at the conflicts of a merge that git is making again, with the commit of its hand changes next in git's list.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readGitFolders } from './git-folders'
import { readHandChangeLines, writeHandChanges } from './hand-changes'
import { conflictPath, mergeCommits } from './merge-trees'
import { readRawCommits } from './raw-commit'
import { readGitFile } from './read-git-file'
import { readTodo } from './rebase-todo'
import type { GitRepository } from './run-git'

interface StoppedMerge {
    gitFolder: string
    // The merge commit git is making again.
    mergeHash: string
    // The first commit git is merging in.
    mergedHash: string
    // The commit of hand changes in the next line.
    handChangesHash: string
}

async function findStoppedMerge(repository: GitRepository): Promise<StoppedMerge | null> {
    const [gitFolder] = await readGitFolders(repository)
    const mergeHead = await readGitFile(gitFolder, 'MERGE_HEAD')
    if (mergeHead === null) return null
    const merge = (await readTodo(gitFolder, 'done')).at(-1)
    if (merge?.command !== 'merge' || merge.commitHash === null) return null
    const next = (await readTodo(gitFolder, 'git-rebase-todo')).find((line) => line.command !== 'drop')
    if (next === undefined || next.commitHash === null) return null
    const handChanges = await readHandChangeLines(repository, [merge, next])
    if (!handChanges.has(next.commitHash)) return null
    const [mergedHash] = mergeHead.split('\n')
    return { gitFolder, mergeHash: merge.commitHash, mergedHash, handChangesHash: next.commitHash }
}

function todoPath({ gitFolder }: StoppedMerge): string {
    return join(gitFolder, 'rebase-merge', 'git-rebase-todo')
}

// Gives the line of hand changes the commit `newHash`, or takes the line out without one. Returns the new list.
async function replaceHandChangesLine(stop: StoppedMerge, newHash: string | undefined): Promise<string> {
    const lines = (await readFile(todoPath(stop), 'utf8')).split('\n')
    const index = lines.findIndex((line) => !line.startsWith('#') && line.includes(stop.handChangesHash))
    if (newHash === undefined) lines.splice(index, 1)
    else lines[index] = lines[index].replace(stop.handChangesHash, newHash)
    const todo = lines.join('\n')
    await writeFile(todoPath(stop), todo)
    return todo
}

/**
 * At a stop for a merge's conflicts, leaves the files that conflict now out of the merge's hand changes, so that git
 * doesn't ask about them again. A file whose old conflict is gone stays in. Does nothing anywhere else.
 */
export async function renewStoppedHandChanges(repository: GitRepository): Promise<void> {
    const stop = await findStoppedMerge(repository)
    if (stop === null) return
    const [now, [merge]] = await Promise.all([
        mergeCommits(repository, 'HEAD', stop.mergedHash),
        readRawCommits(repository, [stop.mergeHash])
    ])
    const conflicting = new Set(now.conflicts.map(conflictPath))
    const handChanges = await writeHandChanges(repository, [merge], (_merge, path) => conflicting.has(path))
    await replaceHandChangesLine(stop, handChanges.get(merge.hash))
}

/**
 * At a stop for a merge's conflicts, takes the merge's hand changes out of the list, and returns how to put them back
 * if git is still stopped there. Null anywhere else.
 */
export async function takeOutStoppedHandChanges(
    repository: GitRepository
): Promise<(() => Promise<void>) | null> {
    const stop = await findStoppedMerge(repository)
    if (stop === null) return null
    const stopState = (): Promise<(string | null)[]> =>
        Promise.all(
            ['MERGE_HEAD', join('rebase-merge', 'done'), join('rebase-merge', 'git-rebase-todo')].map(
                (name) => readGitFile(stop.gitFolder, name)
            )
        )
    const before = await readFile(todoPath(stop), 'utf8')
    await replaceHandChangesLine(stop, undefined)
    const takenOut = await stopState()
    return async () => {
        // git can leave the merge and then fail at the next line, which leaves `done` and the list as they were.
        const now = await stopState()
        if (now.every((content, index) => content === takenOut[index]))
            await writeFile(todoPath(stop), before)
    }
}
