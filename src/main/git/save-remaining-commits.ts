import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { CommandRecord } from '../../shared/command-record'
import { commandProblem } from '../../shared/rebase-command'
import { isFold } from '../../shared/rebase-list'
import type { RemainingCommitsRequest, RemainingLine, RemainingStretch } from '../../shared/remaining-commits'
import { readMadeLabels } from './made-labels'
import { readRemainingState, type RemainingState } from './read-remaining-commits'
import { commandLine } from './rebase-command'
import { ADOPTED_FILE, FOLDER, MARKER, SEQUENCE_EDITOR, TODO_COPY_EDITOR } from './rebase-messages'
import { idOf, writeRemainingScript, type RemainingScript } from './remaining-script'
import { runAction } from './run-action'
import { runGit, type GitRepository } from './run-git'
import { writeSavedLines } from './saved-lines'

export const LIST_MOVED_ON = 'This list is out of date, so press Cancel and open it again.'

// The line of git's list with the request's command in it, when that was changed.
function withCommand(known: RemainingLine, command: string | undefined): RemainingLine {
    if (known.kind !== 'command' || known.command === undefined || command === known.command) return known
    if (commandProblem(command ?? '') !== null) throw new Error('A command is one line of text')
    return { ...known, command, text: `exec ${commandLine(command!)}` }
}

// The request's lines, checked against git's list: each stretch has its own lines with a merge first, and each fold has
// a commit to go into.
function checkedStretches(
    state: RemainingState,
    { listId, stretches }: RemainingCommitsRequest
): RemainingStretch['lines'][] {
    const read = state.commits.stretches
    if (listId !== state.commits.listId || stretches.length !== read.length) throw new Error(LIST_MOVED_ON)
    return stretches.map((lines, index) => {
        const { lines: readLines, canFoldFirst } = read[index]
        const unused = new Map(readLines.map((line) => [idOf(line), line]))
        let hasTarget = canFoldFirst
        const checked = lines.map((line, lineIndex) => {
            const known = unused.get(idOf(line))
            unused.delete(idOf(line))
            const isMergeFirst = readLines[0].kind === 'merge' && lineIndex === 0
            if (known?.kind !== line.kind || (known.kind === 'merge') !== isMergeFirst) {
                throw new Error(LIST_MOVED_ON)
            }
            if (line.kind === 'command') return withCommand(known, line.command)
            if (line.kind === 'commit' && line.action === 'drop') return line
            if (isFold(line) && !hasTarget) throw new Error('There is no older commit to go into')
            hasTarget = true
            return line
        })
        // A command can be taken out of the list. Every other line has to stay.
        const isRemovable = (line: RemainingLine): boolean =>
            line.kind === 'command' && line.command !== undefined
        if (![...unused.values()].every(isRemovable)) throw new Error(LIST_MOVED_ON)
        return checked
    })
}

// The commits among `commitHashes` whose tree is their parent's, which change nothing wherever they are.
async function readEmptyHashes(repository: GitRepository, commitHashes: string[]): Promise<Set<string>> {
    if (commitHashes.length === 0) return new Set()
    const result = await runGit({
        ...repository,
        gitArguments: ['cat-file', '--batch-check=%(objectname)'],
        stdin: commitHashes.map((hash) => `${hash}^{tree}\n${hash}~1^{tree}\n`).join('')
    })
    const trees = result.stdout.toString().split('\n')
    return new Set(commitHashes.filter((_hash, index) => trees[index * 2] === trees[index * 2 + 1]))
}

// A new folder with the list, so the one git has stays whole until git takes the new one.
async function writeFolder(
    state: RemainingState,
    script: RemainingScript
): Promise<{ id: string; folder: string }> {
    const id = randomBytes(8).toString('hex')
    const folder = join(state.gitFolder, FOLDER, id)
    if (state.folder === null) await mkdir(folder, { recursive: true })
    else await cp(state.folder, folder, { recursive: true })
    await writeFile(join(folder, 'todo'), script.todo)
    if (!script.needsMessages) return { id, folder }

    if (state.folder === null) await writeFile(join(folder, ADOPTED_FILE), '')
    // A message left under a commit would be used wherever git next asks at that commit.
    for (const { commitHash } of script.lines) await rm(join(folder, commitHash), { force: true })
    for (const [commitHash, message] of script.messages) await writeFile(join(folder, commitHash), message)
    await writeSavedLines(folder, script.lines, script.todo)
    return { id, folder }
}

async function readIfThere(path: string): Promise<Buffer | null> {
    return existsSync(path) ? readFile(path) : null
}

/** Makes git's list of the remaining commits match the request. Throws when git won't take it. */
export async function saveRemainingCommits(
    repository: GitRepository,
    request: RemainingCommitsRequest
): Promise<CommandRecord> {
    const state = await readRemainingState(repository)
    const stretches = checkedStretches(state, request)
    const foldHashes = stretches
        .flat()
        .flatMap((line) => (line.kind === 'commit' && isFold(line) ? [line.commitHash] : []))
    // Only a squash or fixup into a merge needs to know what the labels already made have.
    const foldsIntoMerge = stretches.some(
        (lines) => lines[0]?.kind === 'merge' && lines.some((line) => line.kind !== 'command' && isFold(line))
    )
    const script = writeRemainingScript(
        state,
        stretches,
        request.stoppedMessage,
        await readEmptyHashes(repository, foldHashes),
        foldsIntoMerge
            ? await readMadeLabels(repository, state.headHash, state.isWaiting)
            : { head: [], labels: new Map() }
    )
    const { id, folder } = await writeFolder(state, script)

    // Saving changes these.
    const kept = ['git-rebase-todo', 'update-refs', MARKER].map((name) =>
        join(state.gitFolder, 'rebase-merge', name)
    )
    const before = await Promise.all(kept.map(readIfThere))
    let record: CommandRecord | null = null
    try {
        record = await runAction(
            repository,
            {
                typedArguments: ['rebase', '--edit-todo'],
                gitArguments: [
                    '-c',
                    'core.abbrev=no',
                    '-c',
                    'rebase.abbreviateCommands=false',
                    '-c',
                    'rebase.missingCommitsCheck=ignore',
                    'rebase',
                    '--edit-todo'
                ],
                differsFromTyped: true
            },
            {
                environment: {
                    GIT_SEQUENCE_EDITOR: script.needsMessages ? SEQUENCE_EDITOR : TODO_COPY_EDITOR,
                    GITLANTERN_REBASE_ID: id
                }
            }
        )
    } finally {
        if (record?.exitCode !== 0) {
            for (const [index, path] of kept.entries()) {
                const contents = before[index]
                if (contents === null) await rm(path, { force: true })
                else await writeFile(path, contents)
            }
            await rm(folder, { recursive: true, force: true })
        }
    }
    if (record.exitCode !== 0) throw new Error(record.output)

    // The folder now in use is the one the marker names.
    if (!script.needsMessages) await rm(folder, { recursive: true, force: true })
    else if (state.folder !== null) await rm(state.folder, { recursive: true, force: true })
    return record
}
