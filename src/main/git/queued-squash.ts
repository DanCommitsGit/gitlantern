// The message waiting for the commits still to be squashed into the one a rebase stopped at, kept right when that
// commit changes.
import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { CommitMessage } from '../../shared/commit-message'
import { readGitFolders } from './git-folders'
import { readHandChangeLines } from './hand-changes'
import { readRemainingState, leadingFolds, type RemainingState } from './read-remaining-commits'
import { readGitFile } from './read-git-file'
import { readRebaseFolder } from './rebase-messages'
import { readTodo } from './rebase-todo'
import { readGitOutput, type GitRepository } from './run-git'
import { defaultFoldMessage, isSameMessage, messageText, readMessageFile } from './stopped-message'
import { splitCommitMessage } from '../../shared/commit-message'

const SKIP_BLOCK =
    'Skipping this commit would squash the next one into the commit being rebased onto. Change the next commit in Remaining commits… first.'

const isFoldCommand = (command: string): boolean => command === 'squash' || command === 'fixup'

/** Why git's skip would rewrite the commit being rebased onto, or null. */
export async function readSkipBlock(repository: GitRepository): Promise<string | null> {
    const [gitFolder] = await readGitFolders(repository)
    const stopped = (await readTodo(gitFolder, 'done')).at(-1)
    if (stopped === undefined || isFoldCommand(stopped.command)) return null
    const next = (await readTodo(gitFolder, 'git-rebase-todo')).find(
        (line) => !['drop', 'exec', 'break'].includes(line.command)
    )
    if (next === undefined || !isFoldCommand(next.command)) return null
    const onto = await readGitFile(gitFolder, join('rebase-merge', 'onto'))
    const head = (await readGitOutput(repository, ['rev-parse', 'HEAD'])).trim()
    return head === onto ? SKIP_BLOCK : null
}

// The rebase's state while a squash or fixup of the list is still to run and GitLantern has a folder for it, otherwise
// null.
async function readQueued(repository: GitRepository): Promise<RemainingState | null> {
    const [gitFolder] = await readGitFolders(repository)
    if ((await readRebaseFolder(gitFolder)) === null) return null
    const left = await readTodo(gitFolder, 'git-rebase-todo')
    const folds = left.filter((line) => isFoldCommand(line.command))
    if (folds.length === 0) return null
    // A line that brings back a merge's hand changes isn't a squash or fixup anyone chose.
    const handChanges = await readHandChangeLines(repository, [
        ...(await readTodo(gitFolder, 'done')),
        ...left
    ])
    return folds.some((line) => !handChanges.has(line.commitHash ?? ''))
        ? readRemainingState(repository)
        : null
}

async function readCommitMessage(repository: GitRepository, revision: string): Promise<CommitMessage> {
    return splitCommitMessage(
        await readGitOutput(repository, ['show', '-s', '--no-show-signature', '--format=%B', revision])
    )
}

/** HEAD's message at a stop with no commit waiting, to give `keepQueuedSquash` after a commit. Null otherwise. */
export async function readPausedMessage(repository: GitRepository): Promise<CommitMessage | null> {
    const [gitFolder] = await readGitFolders(repository)
    const isPaused = existsSync(join(gitFolder, 'rebase-merge')) && !existsSync(join(gitFolder, 'MERGE_MSG'))
    return isPaused ? readCommitMessage(repository, 'HEAD') : null
}

/**
 * Rewrites the message waiting for the squash into the stopped commit. After a commit or amend that changed HEAD's
 * message from `oldMessage`, the message typed last wins. Before a skip, which leaves out the stopped commit so that the
 * squash goes into HEAD, a typed message stays.
 */
export async function keepQueuedSquash(
    repository: GitRepository,
    oldMessage: CommitMessage | null,
    change: 'committed' | 'skipped'
): Promise<void> {
    const state = await readQueued(repository)
    if (state === null || state.folder === null) return
    const folds = leadingFolds(state.commits.stretches[0].lines)
    const head = await readCommitMessage(repository, 'HEAD')
    // Before a skip the stopped commit is still waiting, and afterwards HEAD takes its place.
    const before = change === 'committed' ? oldMessage! : state.stoppedBase
    if (change === 'committed' && isSameMessage(before, head)) return
    // Splitting the stopped commit moves HEAD off it, so git's default may still be the one for that commit.
    const [gitFolder] = await readGitFolders(repository)
    const stopped = await readGitFile(gitFolder, join('rebase-merge', 'stopped-sha'))
    const bases = [before]
    if (stopped !== null) bases.push(await readCommitMessage(repository, stopped))
    const messageOf = (hash: string): CommitMessage => state.messages.get(hash)!
    const usualFor = (base: CommitMessage): CommitMessage | null =>
        defaultFoldMessage(base, folds, state.replacingHashes, messageOf)
    for (const { commitHash } of [...folds].reverse()) {
        const waiting = await readMessageFile(state.folder, commitHash)
        if (waiting === null) continue
        const isDefault = bases.some((base) => isSameMessage(waiting, usualFor(base)))
        const message = isDefault ? usualFor(head) : change === 'committed' ? head : null
        if (message !== null) await writeFile(join(state.folder, commitHash), messageText(message))
        return
    }
}
