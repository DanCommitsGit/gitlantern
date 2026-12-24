import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { CommandRecord } from '../../shared/command-record'
import { commitMessageText } from '../../shared/git-actions'
import { hasCommands } from '../../shared/rebase-command'
import { splitCommitMessage } from '../../shared/commit-message'
import {
    placeName,
    groupRebaseLines,
    rebaseRunMessage,
    type RebasePreview,
    type RebaseRequest,
    type RebaseResult
} from '../../shared/rebase-list'
import { moveHeadAction, rewriteTypedArguments } from '../../shared/rewrite-actions'
import { finishRewrite } from './after-rewrite'
import { checkCommitMessage } from './commit-message-hook'
import { readGitFolders } from './git-folders'
import { writeHandChanges } from './hand-changes'
import { writeReplayPlan } from './history-replay'
import { planRebaseList, type ListPlan } from './list-plan'
import { mergesThatCanChange, readListedCommits, rowsSkippedOnto, type ListedCommits } from './listed-commits'
import { movesWith, readKeepsMergesSetting, readMovedHashes } from './listed-range'
import { moveToCommit, needsStash } from './move-to-commit'
import { readHeadRef, readMovableBranches, type MovableBranch } from './movable-branches'
import { decodeCommitText } from './raw-commit'
import { whileGroupingCommands } from './command-groups'
import { commandEnvironment, withShownCommands } from './rebase-command'
import { doneFileOf, readLastCommand } from './running-command'
import { hasMergeToMake, writeRebaseScript, type RebaseScript } from './rebase-list-todo'
import {
    MESSAGE_EDITOR,
    MESSAGE_SETTINGS,
    rebaseFolderPath,
    removeRebaseFiles,
    SEQUENCE_EDITOR,
    writeRebaseFiles
} from './rebase-messages'
import { runRebaseStep, type RebaseStep } from './rebase-step'
import { readTodo } from './rebase-todo'
import { writeSavedLines } from './saved-lines'
import { runAction } from './run-action'
import { readGitOutput, type GitRepository } from './run-git'
import { readStagedChanges } from './staged-changes'
import { writeTrees } from './tree-changes'

const UNSTOPPED = { isStopped: false, hasConflicts: false, hasStashConflict: false, isAtEdit: false }

// The new message of each run's commit that gets one, by that commit's hash.
function newMessages(listed: ListedCommits, request: RebaseRequest): Map<string, string> {
    const messageOf = (hash: string): ReturnType<typeof splitCommitMessage> => {
        const { message, encoding } = listed.commits.get(hash)!
        return splitCommitMessage(decodeCommitText(message, encoding))
    }
    return new Map(
        groupRebaseLines(request.lines).runs.flatMap((run) => {
            const message = rebaseRunMessage(run, messageOf)
            return message === null
                ? []
                : [[run.target.commitHash, commitMessageText(message.summary, message.description)]]
        })
    )
}

function hasEdit({ lines }: RebaseRequest): boolean {
    return lines.some((line) => line.kind === 'commit' && line.action === 'edit')
}

/** What running the list would run into. Moves no ref and touches no file. */
export async function readRebasePreview(
    repository: GitRepository,
    request: RebaseRequest
): Promise<RebasePreview> {
    const listed = await readListedCommits(repository, request)
    const plan = await planRebaseList(repository, listed, request, newMessages(listed, request))
    if (plan.kind === 'no-commits') return { conflict: null, willStash: false }
    // git's own rebase runs a list with a command.
    if (plan.kind === 'clean' && !hasEdit(request) && !hasCommands(request.commands)) {
        const [headTree] = await writeTrees(repository, [plan.headTree], request.headHash.length)
        return { conflict: null, willStash: await needsStash(repository, request.headHash, headTree) }
    }
    // git's rebase stashes any change to a tracked file.
    const changes = await readGitOutput(repository, [
        '--no-optional-locks',
        'status',
        '--porcelain',
        '--untracked-files=no'
    ])
    // git doesn't reuse how a merge was resolved, so it stops there before reaching what the plan found.
    const conflict = plan.resolvedMerge ?? (plan.kind === 'conflicts' ? plan.conflict : null)
    return { conflict, willStash: changes !== '' }
}

export interface ListRebase {
    request: RebaseRequest
    listed: ListedCommits
    messages: Map<string, string>
    // Empty when other branches stay where they are. Each moves with the commit `movesWithHash`.
    movedBranches: (MovableBranch & { movesWithHash: string })[]
    typedArguments: string[]
}

async function rebaseByMoving(
    repository: GitRepository,
    { request, listed, messages, movedBranches, typedArguments }: ListRebase,
    plan: Extract<ListPlan, { kind: 'clean' }>
): Promise<RebaseResult> {
    const { headHash, baseHash, lines, onto } = request

    const checkedMessages = new Map<string, string>()
    for (const [commitHash, message] of messages) {
        const checked = await checkCommitMessage(repository, message, typedArguments)
        if ('refusal' in checked) return { ...UNSTOPPED, record: checked.refusal, newHashes: null }
        checkedMessages.set(commitHash, checked.message)
    }
    const commits = plan.commits.map((commit) => ({
        ...commit,
        message: checkedMessages.get(commit.oldCommit.hash)
    }))

    const { hashOf, rewritten } = await writeReplayPlan(repository, { ...plan, commits }, headHash.length)
    const newHeadHash = hashOf(plan.head)
    const newHashOf = (oldHash: string): string | undefined => {
        const parent = plan.places.get(oldHash)
        return parent === undefined || parent === null ? undefined : hashOf(parent)
    }

    const droppedHashes = new Set(
        lines.flatMap((line) => (line.kind === 'commit' && line.action === 'drop' ? [line.commitHash] : []))
    )
    const branchMoves = movedBranches.flatMap(({ name, tipHash, movesWithHash }) => {
        const newHash = droppedHashes.has(movesWithHash) ? undefined : newHashOf(movesWithHash)
        return newHash === undefined || newHash === tipHash ? [] : [{ name, oldHash: tipHash, newHash }]
    })

    // git's own message for a rebase, which the reflog view reads.
    const headName = (await readHeadRef(repository)) ?? 'HEAD'
    const { record, hasMoved, hasStashConflict } = await moveToCommit(repository, {
        oldHeadHash: headHash,
        newHeadHash,
        typedArguments,
        moveRefs: moveHeadAction({
            typedArguments,
            reflogMessage: `rebase (finish): ${headName} onto ${onto?.commitHash ?? baseHash ?? 'root'}`,
            oldHeadHash: headHash,
            newHeadHash,
            branchMoves
        })
    })
    if (!hasMoved) return { ...UNSTOPPED, record, newHashes: null }

    // Folded commits take the hash of the commit they went into, as `git rebase` reports them.
    const foldedHashes = groupRebaseLines(lines).runs.flatMap((run) =>
        run.folded.flatMap((line) => {
            const newHash = newHashOf(line.commitHash)
            return newHash === undefined || !listed.commits.has(line.commitHash)
                ? []
                : [[line.commitHash, newHash] as [string, string]]
        })
    )
    const newHashes = new Map([...foldedHashes, ...rewritten])
    await finishRewrite(repository, newHashes)
    return { ...UNSTOPPED, record, hasStashConflict, newHashes: Object.fromEntries(newHashes) }
}

// Each kept row with its new hash, when git's rebase made one first-parent commit for each.
async function readRebasedHashes(
    repository: GitRepository,
    { baseHash, lines, onto }: RebaseRequest
): Promise<Record<string, string> | null> {
    const excludedHash = onto?.commitHash ?? baseHash
    const newRows = (
        await readGitOutput(repository, [
            'rev-list',
            '--first-parent',
            '--reverse',
            'HEAD',
            ...(excludedHash === null ? [] : [`^${excludedHash}`])
        ])
    )
        .split('\n')
        .filter((hash) => hash !== '')
    const { runs } = groupRebaseLines(lines)
    if (runs.length !== newRows.length) return null
    return Object.fromEntries(
        runs.flatMap((run, index) =>
            [run.target, ...run.folded].map((line) => [line.commitHash, newRows[index]])
        )
    )
}

async function startRebase(
    repository: GitRepository,
    { request, movedBranches, typedArguments }: ListRebase,
    { todo, messages, hasMerge }: RebaseScript,
    // Gets the folder of the rebase's files, before git runs.
    onFolder: (folder: string) => void
): Promise<CommandRecord> {
    const [gitFolder] = await readGitFolders(repository)
    const pickedName = request.onto === null ? null : placeName(request.onto)
    const id = await writeRebaseFiles(gitFolder, todo, messages, pickedName)
    const folder = rebaseFolderPath(gitFolder, id)
    onFolder(folder)
    await writeSavedLines(
        folder,
        request.lines.filter((line) => line.kind === 'commit'),
        todo
    )
    const start = (): Promise<CommandRecord> =>
        runAction(
            repository,
            {
                typedArguments,
                gitArguments: [
                    '-c',
                    'core.abbrev=no',
                    '-c',
                    'rebase.abbreviateCommands=false',
                    '-c',
                    'rebase.missingCommitsCheck=ignore',
                    ...MESSAGE_SETTINGS,
                    'rebase',
                    '-i',
                    '--autostash',
                    '--empty=drop',
                    '--no-autosquash',
                    hasMerge ? '--rebase-merges=no-rebase-cousins' : '--no-rebase-merges',
                    movedBranches.length > 0 ? '--update-refs' : '--no-update-refs',
                    ...(request.onto === null ? [] : ['--onto', request.onto.commitHash]),
                    request.baseHash ?? '--root'
                ],
                differsFromTyped: true
            },
            {
                environment: {
                    GIT_EDITOR: MESSAGE_EDITOR,
                    GIT_SEQUENCE_EDITOR: SEQUENCE_EDITOR,
                    GITLANTERN_REBASE_ID: id,
                    ...commandEnvironment(folder, doneFileOf(gitFolder))
                },
                // A command can take any length of time.
                ...(hasCommands(request.commands) ? { timeoutMilliseconds: 0 } : {})
            }
        )
    return hasCommands(request.commands) ? whileGroupingCommands(folder, start) : start()
}

async function isStoppedAtEdit(step: RebaseStep, gitFolder: string): Promise<boolean> {
    // git also writes `amend` when a hook refuses a reworded message.
    if (!step.isStopped || step.hasConflicts || !existsSync(join(gitFolder, 'rebase-merge', 'amend'))) {
        return false
    }
    return (await readTodo(gitFolder, 'done')).at(-1)?.command === 'edit'
}

export async function rebaseWithGit(
    repository: GitRepository,
    rebase: ListRebase,
    plan: Pick<ListPlan, 'redundantHashes' | 'skippedMerges' | 'mergesOnPickedPlace' | 'rootlessHashes'>
): Promise<RebaseResult> {
    const { redundantHashes } = plan
    const { request, listed, messages, movedBranches } = rebase
    const ontoHash = request.onto?.commitHash ?? null
    // The plan stops at its first conflict. The rows that merge what `onto` has are known without the plan.
    const mergesOnPickedPlace = new Set([
        ...plan.mergesOnPickedPlace,
        ...(ontoHash === null ? [] : rowsSkippedOnto(listed, request))
    ])
    const skippedMerges = new Set([...plan.skippedMerges, ...mergesOnPickedPlace])
    const movableBranches = new Map<string, string[]>()
    for (const { name, movesWithHash } of movedBranches) {
        movableBranches.set(movesWithHash, [...(movableBranches.get(movesWithHash) ?? []), name])
    }
    // A branch at a dropped commit stays.
    for (const line of request.lines) {
        if (line.kind === 'commit' && line.action === 'drop') movableBranches.delete(line.commitHash)
    }
    // git would move a branch at one of these commits onto the empty commit it rebases onto for a new first commit.
    // shortcut: a first commit that conflicts and is then skipped still takes its branch there, as the plan can't know.
    for (const commitHash of plan.rootlessHashes) movableBranches.delete(commitHash)
    // Without a commit in a skipped merge's place, git would fold the rows into the commit before.
    const foldedIntoSkipped = groupRebaseLines(request.lines).runs.flatMap(({ target, folded }) =>
        skippedMerges.has(target.commitHash) && folded.some((line) => !redundantHashes.has(line.commitHash))
            ? [target.commitHash]
            : []
    )
    const script = writeRebaseScript({
        listed,
        startHash: ontoHash ?? request.baseHash,
        movedHashes: await readMovedHashes(repository, request, request.headHash),
        lines: request.lines,
        messages,
        movableBranches,
        redundantHashes,
        commands: request.commands,
        handChanges: await writeHandChanges(
            repository,
            mergesThatCanChange(listed, request),
            // git skips a merge of commits the picked place already has, so its resolved conflicts aren't needed.
            (merge) => mergesOnPickedPlace.has(merge.hash),
            new Set(foldedIntoSkipped)
        ),
        skippedMerges
    })

    // Read now because a rebase that finishes without stopping leaves no autostash to read the staged changes from.
    const stagedBefore = await readStagedChanges(repository, request.headHash)
    let folder = ''
    const start = (): Promise<CommandRecord> =>
        startRebase(repository, rebase, script, (created) => (folder = created))
    const step = await runRebaseStep(repository, start, stagedBefore)
    const [gitFolder] = await readGitFolders(repository)
    // Read before the files of a finished rebase are removed.
    const command = hasCommands(request.commands) ? await readLastCommand(gitFolder, folder) : null
    if (!step.isStopped) await removeRebaseFiles(gitFolder)
    const hasFinished = !step.isStopped && step.record.exitCode === 0
    return {
        ...step,
        record: { ...step.record, output: withShownCommands(step.record.output) },
        command,
        isAtCommand:
            step.isStopped &&
            !step.hasConflicts &&
            (await readTodo(gitFolder, 'done')).at(-1)?.command === 'exec',
        isAtEdit: await isStoppedAtEdit(step, gitFolder),
        newHashes: hasFinished ? await readRebasedHashes(repository, request) : null
    }
}

/** What moving HEAD and git's rebase both start from. Throws when the list doesn't fit the repository. */
export async function prepareListRebase(
    repository: GitRepository,
    request: RebaseRequest
): Promise<ListRebase> {
    const listed = await readListedCommits(repository, request)
    const movableBranches = (await readMovableBranches(repository, new Set(listed.commits.keys()))).flatMap(
        (branch) => {
            const movesWithHash = movesWith(listed, request.keepsMerges, branch.tipHash)
            return movesWithHash === null ? [] : [{ ...branch, movesWithHash }]
        }
    )
    const { onto } = request
    return {
        request,
        listed,
        messages: newMessages(listed, request),
        movedBranches: request.movesOtherBranches ? movableBranches : [],
        typedArguments: rewriteTypedArguments({
            parentHash: request.baseHash,
            hasMerge: hasMergeToMake(listed),
            movesOtherBranches: movableBranches.length === 0 ? null : request.movesOtherBranches,
            onto:
                onto === null
                    ? undefined
                    : {
                          name: placeName(onto),
                          leavesOffOlder: onto.oldestHash !== null,
                          keepsMerges: request.keepsMerges,
                          gitKeepsMerges: await readKeepsMergesSetting(repository)
                      },
            afterEveryCommit: request.commands?.afterEveryCommit
        })
    }
}

/**
 * Rewrites the current branch as the list says. Moves to the new commits directly when `planRebaseList` can make them and
 * no line stops to edit, and otherwise runs git's rebase, which can stop.
 */
export async function runRebaseList(
    repository: GitRepository,
    request: RebaseRequest
): Promise<RebaseResult> {
    const rebase = await prepareListRebase(repository, request)
    const { listed } = rebase

    const plan = await planRebaseList(repository, listed, request, rebase.messages)
    if (hasEdit(request)) return rebaseWithGit(repository, rebase, plan)
    if (plan.kind === 'no-commits') throw new Error('This list would leave no commits')
    return plan.kind === 'clean' && !hasCommands(request.commands)
        ? rebaseByMoving(repository, rebase, plan)
        : rebaseWithGit(repository, rebase, plan)
}
