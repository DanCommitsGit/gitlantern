import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { splitCommitMessage } from '../../shared/commit-message'
import type { Pause, PauseReason } from '../../shared/repository-types'
import { readShortCommit } from './read-short-commit'
import { findUnappliedMessage } from './rebase-messages'
import { commitLineCount, readTodo } from './rebase-todo'
import { readGitOutput, type GitRepository } from './run-git'

async function readReason(
    repository: GitRepository,
    gitFolder: string,
    handChanges: ReadonlyMap<string, string>
): Promise<PauseReason> {
    // Git keeps this file while it waits at an `edit` line, or after a hook refused a reworded message.
    if (existsSync(join(gitFolder, 'rebase-merge', 'amend'))) return { why: 'edit' }
    const lastDone = (await readTodo(gitFolder, 'done')).at(-1)
    if (lastDone?.command === 'exec') return { why: 'command-failed', command: lastDone.argument }
    const [next] = await readTodo(gitFolder, 'git-rebase-todo')
    // A commit that couldn't start is in both lists.
    if (lastDone?.commitHash && lastDone.commitHash === next?.commitHash) {
        const commitHash = handChanges.get(lastDone.commitHash) ?? lastDone.commitHash
        return { why: 'before-commit', commit: await readShortCommit(repository, commitHash) }
    }
    return { why: 'after-commit', commit: await readShortCommit(repository, 'HEAD') }
}

/** Why a rebase with no commit waiting and no conflict is stopped, and what is left of it. */
export async function readPause(
    repository: GitRepository,
    gitFolder: string,
    isUntouched: boolean,
    // What `readHandChangeLines` finds in the whole list.
    handChanges: ReadonlyMap<string, string>
): Promise<Pause> {
    const output = await readGitOutput(repository, [
        '--no-optional-locks',
        'show',
        '-s',
        '--format=%P%x00%B',
        'HEAD'
    ])
    const [parents = '', message = ''] = output.split('\0')
    const left = await readTodo(gitFolder, 'git-rebase-todo')
    const reason = await readReason(repository, gitFolder, handChanges)
    const unapplied = await findUnappliedMessage(repository, gitFolder)
    return {
        ...reason,
        commitsLeft: commitLineCount(left.filter((line) => !handChanges.has(line.commitHash ?? ''))),
        isUntouched,
        canSplit: reason.why === 'edit' && isUntouched && parents.split(' ').filter(Boolean).length === 1,
        headMessage: splitCommitMessage(unapplied === null ? message : await readFile(unapplied, 'utf8'))
    }
}
