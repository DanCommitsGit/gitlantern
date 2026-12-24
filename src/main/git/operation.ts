import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Operation, OperationKind } from '../../shared/repository-types'
import { shortHashOf } from '../../shared/short-hash'
import { withoutGitComments, withoutMergeComments } from './git-comments'
import { readGitFolders } from './git-folders'
import { isAncestor } from './is-ancestor'
import { splitCommitMessage } from '../../shared/commit-message'
import { readGitFile } from './read-git-file'
import { readShortCommit } from './read-short-commit'
import { readHandChangeLines } from './hand-changes'
import { readPause } from './rebase-pause'
import { readPickedName, readRebaseFolder, readStoppedMessage } from './rebase-messages'
import { readRebaseReflog } from './rebase-reflog'
import { readLiveCommand } from './running-command'
import { commitLineCount, namesCommit, readTodo } from './rebase-todo'
import { readGitOutput, type GitRepository } from './run-git'

// A branch at the commit, local ones first, or else the commit's short hash.
async function nameOfCommit(repository: GitRepository, commitHash: string): Promise<string> {
    const output = await readGitOutput(repository, [
        'for-each-ref',
        `--points-at=${commitHash}`,
        '--format=%(refname:short)',
        'refs/heads',
        'refs/remotes'
    ])
    return output.split('\n').find((name) => name !== '') ?? shortHashOf(commitHash)
}

async function isMergeCommit(repository: GitRepository, revision: string): Promise<boolean> {
    const parents = await readGitOutput(repository, ['rev-parse', `${revision}^@`])
    return parents.trim().split('\n').length > 1
}

// The name of the branch or commit that `mergeHash` merged in, or undefined when it isn't a merge.
async function nameOfMergedCommit(repository: GitRepository, mergeHash: string): Promise<string | undefined> {
    const parents = await readGitOutput(repository, ['rev-parse', `${mergeHash}^@`])
    const mergedHash = parents.split('\n')[1]
    return mergedHash ? nameOfCommit(repository, mergedHash) : undefined
}

/** The file in the git folder holding the message `--continue` commits with. */
export function messageFileOf(kind: OperationKind): string {
    return kind === 'rebase' ? join('rebase-merge', 'message') : 'MERGE_MSG'
}

async function readMessage(gitFolder: string, kind: OperationKind): Promise<Operation['message']> {
    const message = (await readGitFile(gitFolder, messageFileOf(kind))) ?? ''
    if (kind === 'merge') return splitCommitMessage(withoutMergeComments(message))
    // Git keeps current-fixups while a rebase is in the middle of squash or fixup lines.
    const isSquashing = existsSync(join(gitFolder, 'rebase-merge', 'current-fixups'))
    return splitCommitMessage(withoutGitComments(message, isSquashing))
}

async function countChangedFiles(repository: GitRepository, tree: string): Promise<number> {
    const output = await readGitOutput(repository, [
        '--no-optional-locks',
        'diff',
        '--name-only',
        '-z',
        tree,
        '--'
    ])
    return output.split('\0').filter((path) => path !== '').length
}

// AUTO_MERGE is the tree git wrote when it stopped, conflict markers included.
async function readChangedSinceStopCount(
    repository: GitRepository,
    gitFolder: string
): Promise<number | null> {
    if ((await readGitFile(gitFolder, 'AUTO_MERGE')) === null) return null
    return countChangedFiles(repository, 'AUTO_MERGE')
}

/**
 * The operation git stopped in the middle of, read from the files git keeps in the git folder while it waits.
 * Conflicts left by `git stash pop`, `git am` or a rebase with the apply backend have none.
 */
export async function readOperation(
    repository: GitRepository,
    branchName: string | null,
    hasConflicts: boolean
): Promise<Operation | null> {
    const [gitFolder] = await readGitFolders(repository)
    const currentName = async (): Promise<string> =>
        branchName ?? shortHashOf(await readGitOutput(repository, ['rev-parse', 'HEAD']))
    const operationOf = async (
        kind: OperationKind,
        sides: { oursName: string; theirsName: string },
        stoppedHash: string | null
    ): Promise<Operation> => ({
        kind,
        ...sides,
        stoppedAt: stoppedHash === null ? null : await readShortCommit(repository, stoppedHash),
        message: await readMessage(gitFolder, kind),
        changedSinceStopCount: await readChangedSinceStopCount(repository, gitFolder),
        canSkip: false,
        hasEarlierWork: false
    })

    const rebasedBranch = await readGitFile(gitFolder, join('rebase-merge', 'head-name'))
    if (rebasedBranch !== null) {
        const onto = await readGitFile(gitFolder, join('rebase-merge', 'onto'))
        const origHead = await readGitFile(gitFolder, join('rebase-merge', 'orig-head'))
        const branch = rebasedBranch.startsWith('refs/heads/')
            ? rebasedBranch.slice('refs/heads/'.length)
            : null
        const pickedName = await readPickedName(gitFolder)
        // With --root, git makes a commit of its own to rebase onto. A rebase onto a picked place is
        // never in place, even when the branch already has the place's commit.
        const isInPlace =
            pickedName === null &&
            ((await readGitFile(gitFolder, join('rebase-merge', 'squash-onto'))) !== null ||
                (onto !== null && origHead !== null && (await isAncestor(repository, onto, origHead))))
        let stoppedHash = await readGitFile(gitFolder, join('rebase-merge', 'stopped-sha'))
        // A stop at a merge's hand changes is a stop at the merge.
        const done = await readTodo(gitFolder, 'done')
        const left = await readTodo(gitFolder, 'git-rebase-todo')
        const handChanges = await readHandChangeLines(repository, [...done, ...left])
        const lastHash = done.at(-1)?.commitHash
        const merge = lastHash && handChanges.get(lastHash)
        const isAtHandChanges = merge && stoppedHash !== null && lastHash.startsWith(stoppedHash)
        if (isAtHandChanges) stoppedHash = merge
        // When git skipped the merge, the hand changes go into a commit of their own or into the commit before.
        const isAtMergeEdits =
            isAtHandChanges && done.at(-1)?.command === 'fixup' && (await isMergeCommit(repository, 'HEAD'))
        const listed = left.filter((line) => !handChanges.has(line.commitHash ?? ''))
        const stopped = await operationOf(
            'rebase',
            {
                oursName: pickedName ?? (onto === null ? 'HEAD' : await nameOfCommit(repository, onto)),
                theirsName: branch ?? shortHashOf(origHead ?? '')
            },
            stoppedHash
        )
        const isMerging = (await readGitFile(gitFolder, 'MERGE_HEAD')) !== null
        const reflog = await readRebaseReflog(repository)
        const operation = {
            ...stopped,
            // MERGE_MSG is there while the changes of the commit git stopped at are waiting to be committed.
            canSkip: stoppedHash !== null && existsSync(join(gitFolder, 'MERGE_MSG')),
            hasEarlierWork: reflog.hasWork,
            commitsLeft: commitLineCount(listed),
            // Remaining commits… also lists an `exec` line that has no commit after it.
            hasRemainingCommits: listed.some((line) => namesCommit(line) || line.command === 'exec'),
            stepsDone: done.length,
            ...(isAtMergeEdits ? { isAtMergeEdits } : {}),
            mergedName:
                isMerging && stoppedHash !== null
                    ? await nameOfMergedCommit(repository, stoppedHash)
                    : undefined
        }
        const rebase = isInPlace ? { ...operation, inPlace: { branchName: branch } } : operation
        const folder = await readRebaseFolder(gitFolder)
        const command = folder === null ? null : await readLiveCommand(repository, gitFolder, folder)
        if (command !== null)
            return { ...rebase, message: { summary: '', description: '' }, running: { command } }
        // With no commit waiting and no conflict, git has paused between commits.
        if (hasConflicts || existsSync(join(gitFolder, 'MERGE_MSG'))) {
            const message = await readStoppedMessage(repository, gitFolder)
            return message === null ? rebase : { ...rebase, message: splitCommitMessage(message) }
        }
        const pause = await readPause(repository, gitFolder, reflog.isUntouchedSinceStop, handChanges)
        return {
            ...rebase,
            message: { summary: '', description: '' },
            changedSinceStopCount: await countChangedFiles(repository, 'HEAD'),
            pause
        }
    }

    const mergeHead = await readGitFile(gitFolder, 'MERGE_HEAD')
    if (mergeHead !== null) {
        // MERGE_HEAD lists one commit per line, several for an octopus merge.
        const theirsName = await nameOfCommit(repository, mergeHead.split('\n')[0])
        return operationOf('merge', { oursName: await currentName(), theirsName }, null)
    }

    for (const [kind, file] of [
        ['cherry-pick', 'CHERRY_PICK_HEAD'],
        ['revert', 'REVERT_HEAD']
    ] as const) {
        const commitHash = await readGitFile(gitFolder, file)
        if (commitHash !== null)
            return operationOf(
                kind,
                { oursName: await currentName(), theirsName: shortHashOf(commitHash) },
                commitHash
            )
    }
    return null
}

const STOP_FILES = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply']

/** Whether git has state files for a command that stopped partway. */
export async function hasStopFiles(repository: GitRepository): Promise<boolean> {
    const [gitFolder] = await readGitFolders(repository)
    return STOP_FILES.some((name) => existsSync(join(gitFolder, name)))
}

/**
 * Whether a command left git stopped partway, with files to resolve or a step to finish or abort. Unlike
 * readOperation, this also counts a squash that stopped on a conflict, which leaves none of the STOP_FILES.
 */
export async function readStop(
    repository: GitRepository
): Promise<{ isStopped: boolean; hasConflicts: boolean }> {
    const conflicted = await readGitOutput(repository, [
        '--no-optional-locks',
        'diff',
        '--name-only',
        '--diff-filter=U'
    ])
    const hasConflicts = conflicted.trim() !== ''
    return { isStopped: hasConflicts || (await hasStopFiles(repository)), hasConflicts }
}
