import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { splitCommitMessage, type CommitMessage } from '../../shared/commit-message'
import { isFold, type RebaseCommitLine, type RebaseListRow } from '../../shared/rebase-list'
import type { RemainingCommits, RemainingLine, RemainingStretch } from '../../shared/remaining-commits'
import { readGitFolders } from './git-folders'
import { readHandChangeLines } from './hand-changes'
import { readGitFile } from './read-git-file'
import { logRows } from './read-rebase-list'
import { findUnappliedMessage, readRebaseFolder } from './rebase-messages'
import { parseTodo, type TodoLine } from './rebase-todo'
import { commitNamesIn, parseEntries, toSegments, type Segment } from './remaining-todo'
import { readGitOutput, runGit, type GitRepository } from './run-git'
import { chosenLine, readSavedLines } from './saved-lines'
import { defaultFoldMessage, isSameMessage, readMessageFile } from './stopped-message'

const NO_REBASE = 'No rebase is stopped'

/** What git's files say about a stopped rebase's remaining list. */
export interface RemainingState {
    gitFolder: string
    segments: Segment[]
    // The commits git's list folds in with `fixup -C` or `-c`.
    replacingHashes: ReadonlySet<string>
    // GitLantern's folder of this rebase, or null when it has none.
    folder: string | null
    // The commit git stopped at, or the commit at HEAD when none is waiting.
    stoppedHash: string
    headHash: string
    // Whether the changes of the commit git stopped at are still to be committed.
    isWaiting: boolean
    // The message the stopped commit has before any remaining commit is folded into it.
    stoppedBase: CommitMessage
    // Whether a commit git has already run is squashed into the stopped one, so that git asks for a message.
    hasSquashRun: boolean
    messages: Map<string, CommitMessage>
    commits: RemainingCommits
}

/** Resolves each name, which can be a short hash, to the commit's full hash. */
async function readFullHashes(repository: GitRepository, names: string[]): Promise<Map<string, string>> {
    if (names.length === 0) return new Map()
    const result = await runGit({
        ...repository,
        gitArguments: ['cat-file', '--batch-check=%(objectname)'],
        stdin: names.map((name) => `${name}^{commit}\n`).join('')
    })
    const hashes = result.stdout.toString().split('\n')
    return new Map(
        names.map((name, index) => {
            if (!/^[0-9a-f]+$/.test(hashes[index] ?? '')) throw new Error(`Couldn't read the commit ${name}`)
            return [name, hashes[index]]
        })
    )
}

// Whether HEAD is a commit this rebase made or moved past, so that a fold can't rewrite the commit rebased onto.
function hasApplied(
    headHash: string,
    ontoHash: string | null,
    done: TodoLine[],
    nextHash: string | null
): boolean {
    if (headHash === ontoHash) return false
    const last = done.findLast(
        (line) =>
            !['drop', 'exec', 'break', 'noop'].includes(line.command) &&
            // A commit that couldn't start is in both lists.
            (nextHash === null || line.commitHash !== nextHash)
    )
    return last !== undefined && !['label', 'reset', 'update-ref'].includes(last.command)
}

export function isLeadingFold(line: RemainingLine): line is RebaseCommitLine {
    return line.kind !== 'command' && isFold(line)
}

/** The folds before the first commit or merge that stays, which go into the stopped commit. */
export function leadingFolds(lines: readonly RemainingLine[]): RebaseCommitLine[] {
    const folds: RebaseCommitLine[] = []
    for (const line of lines) {
        if (line.kind === 'merge') break
        if (line.kind === 'command' || line.action === 'drop') continue
        if (!isFold(line)) break
        folds.push(line)
    }
    return folds
}

export async function readRemainingState(repository: GitRepository): Promise<RemainingState> {
    const [gitFolder] = await readGitFolders(repository)
    const rebaseFolder = join(gitFolder, 'rebase-merge')
    const headName = await readGitFile(rebaseFolder, 'head-name')
    if (headName === null) throw new Error(NO_REBASE)

    const todoText = await readFile(join(rebaseFolder, 'git-rebase-todo'), 'utf8').catch(() => '')
    const doneText = await readFile(join(rebaseFolder, 'done'), 'utf8').catch(() => '')
    const done = parseTodo(doneText)
    const stoppedSha = await readGitFile(rebaseFolder, 'stopped-sha')
    const fullHashes = await readFullHashes(repository, [
        ...commitNamesIn(todoText),
        ...(stoppedSha === null ? [] : [stoppedSha])
    ])
    const entries = parseEntries(todoText, fullHashes)
    const todoLines = parseTodo(entries.map((entry) => entry.text).join('\n'))
    const handChanges = await readHandChangeLines(repository, [...done, ...todoLines])
    const folder = await readRebaseFolder(gitFolder)
    const saved = await readSavedLines(folder)

    const segments = toSegments(entries, new Set(handChanges.keys()), (entry) => ({
        kind: 'commit',
        commitHash: entry.commitHash!,
        ...chosenLine(entry.commitHash!, entry.command, saved)
    }))
    const units = segments.flatMap((segment) => segment.units)
    const replacingHashes = new Set(
        entries.flatMap(({ command, option, commitHash }) =>
            command === 'fixup' && option !== null ? [commitHash!] : []
        )
    )
    const lineHashes = units.flatMap(({ line }) => (line.kind === 'command' ? [] : [line.commitHash]))
    // A command git is to run again can be all that is left.
    if (units.length === 0) throw new Error('No commits are left in this rebase')

    const headHash = (await readGitOutput(repository, ['rev-parse', 'HEAD'])).trim()
    const conflicted = await readGitOutput(repository, [
        '--no-optional-locks',
        'diff',
        '--name-only',
        '--diff-filter=U'
    ])
    const isWaiting = conflicted.trim() !== '' || existsSync(join(gitFolder, 'MERGE_MSG'))
    const waitingSha = isWaiting && stoppedSha !== null ? fullHashes.get(stoppedSha)! : null
    const stoppedHash = waitingSha === null ? headHash : (handChanges.get(waitingSha) ?? waitingSha)

    const newestFirst = [...lineHashes].reverse()
    const logged = await logRows(
        repository,
        ['--no-walk=unsorted', '--stdin'],
        [...new Set([...newestFirst, stoppedHash, headHash])].map((hash) => `${hash}\n`).join('')
    )
    const rowOf = new Map<string, RebaseListRow>(logged.map((row) => [row.hash, row]))
    const messages = new Map(logged.map((row) => [row.hash, row.message]))

    // The line git stopped on, when its commit is waiting.
    const stoppedLine = waitingSha === null ? undefined : done.at(-1)
    let stoppedBase: CommitMessage
    if (stoppedLine === undefined) {
        const unapplied = await findUnappliedMessage(repository, gitFolder)
        stoppedBase =
            unapplied === null
                ? messages.get(headHash)!
                : splitCommitMessage(await readFile(unapplied, 'utf8'))
    } else if (stoppedLine.command === 'squash' || stoppedLine.command === 'fixup') {
        const fold: RebaseCommitLine = {
            kind: 'commit',
            commitHash: stoppedHash,
            ...chosenLine(stoppedHash, stoppedLine.command, saved)
        }
        stoppedBase =
            defaultFoldMessage(messages.get(headHash)!, [fold], new Set(), () =>
                messages.get(stoppedHash)!
            ) ?? messages.get(headHash)!
    } else {
        const pending = folder === null ? null : await readMessageFile(folder, stoppedHash)
        stoppedBase = pending ?? messages.get(stoppedHash)!
    }

    let hasSquashRun = false
    for (const line of [...done].reverse()) {
        if (line.command === 'drop' || line.commitHash === todoLines[0]?.commitHash) continue
        const action = chosenLine(line.commitHash ?? '', line.command, saved).action
        hasSquashRun ||= action === 'squash'
        if (line.command !== 'squash' && line.command !== 'fixup') break
    }

    const firstCanFold =
        isWaiting ||
        hasApplied(headHash, await readGitFile(rebaseFolder, 'onto'), done, todoLines[0]?.commitHash ?? null)
    const stretches: RemainingStretch[] = segments.flatMap((segment, index) => {
        if (segment.units.length === 0) return []
        const startsWithMerge = segment.units[0].line.kind === 'merge'
        const canFoldFirst = startsWithMerge || (index === 0 && firstCanFold)
        return [{ lines: segment.units.map((unit) => unit.line), canFoldFirst }]
    })

    let stoppedMessage: CommitMessage | null = null
    const folds = stretches[0].canFoldFirst ? leadingFolds(stretches[0].lines) : []
    if (folder !== null) {
        for (const { commitHash } of [...folds].reverse()) {
            const message = await readMessageFile(folder, commitHash)
            if (message === null) continue
            const usual = defaultFoldMessage(stoppedBase, folds, replacingHashes, (hash) =>
                messages.get(hash)!
            )
            if (!isSameMessage(message, usual)) stoppedMessage = message
            break
        }
    }

    const branchName = headName.startsWith('refs/heads/') ? headName.slice('refs/heads/'.length) : null
    return {
        gitFolder,
        segments,
        replacingHashes,
        folder,
        stoppedHash,
        stoppedBase,
        hasSquashRun,
        headHash,
        isWaiting,
        messages,
        commits: {
            listId: createHash('sha1').update(`${todoText}\0${doneText}`).digest('hex'),
            branchName,
            // With a new message still waiting, or a fold under way, this isn't the message git logged.
            stoppedAt: { ...rowOf.get(stoppedHash)!, message: stoppedBase },
            stoppedMessage,
            stretches,
            rows: newestFirst.map((hash) => rowOf.get(hash)!)
        }
    }
}

export async function readRemainingCommits(repository: GitRepository): Promise<RemainingCommits> {
    return (await readRemainingState(repository)).commits
}
