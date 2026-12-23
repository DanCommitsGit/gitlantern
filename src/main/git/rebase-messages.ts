import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readGitFile } from './read-git-file'
import { readTodo, type TodoLine } from './rebase-todo'
import { readGitOutput, type GitRepository } from './run-git'

// Each interactive rebase of GitLantern's list has a folder, <git folder>/gitlantern-rebase/<id>/, with these files:
// - "todo" is the list that replaces git's own.
// - A file named by a commit's hash is the new message for when git asks for one at that commit.
// - "onto" is the name of the place picked to rebase onto, and is missing when none was picked.
// - "lines" is what was chosen for each commit, as `saved-lines` writes it.
// - "adopted" is there when the rebase wasn't started from GitLantern's list.
// The file rebase-merge/gitlantern holds the id, and git deletes it when the rebase ends.
export const FOLDER = 'gitlantern-rebase'
export const MARKER = 'gitlantern'
export const ADOPTED_FILE = 'adopted'

/**
 * Settings that keep a message as it is written, lines starting with "#" included, without git's notes. Needed when the
 * rebase starts and on every step after.
 */
export const MESSAGE_SETTINGS = [
    '-c',
    'commit.cleanup=whitespace',
    '-c',
    'commit.status=false',
    '-c',
    'i18n.commitEncoding=UTF-8'
]

// Git runs these with its shell as `sh -c '<script> "$@"' <script> <file>`. Only shell builtins, because the shell
// that comes with git may have no other programs on PATH. The git folder comes from the file's path.

const COPY_TODO = `git_folder=\${1%/rebase-merge/*}
    while IFS= read -r line || [ -n "$line" ]; do
        printf '%s\\n' "$line"
    done < "$git_folder/${FOLDER}/$GITLANTERN_REBASE_ID/todo" > "$1"`

export const SEQUENCE_EDITOR = `put_todo() {
    ${COPY_TODO} &&
        printf '%s\\n' "$GITLANTERN_REBASE_ID" > "\${1%/*}/${MARKER}"
}
put_todo`

// Replaces the list and leaves the rebase without GitLantern's messages.
export const TODO_COPY_EDITOR = `put_todo() {
    ${COPY_TODO}
}
put_todo`

// Writes the message of the commit on the last line of rebase-merge/done, or leaves git's when there is none.
export const MESSAGE_EDITOR = `put_message() {
    file=$1
    git_folder=\${1%/*}
    git_folder=\${git_folder%/rebase-merge}
    [ -f "$git_folder/rebase-merge/${MARKER}" ] || return 0
    read -r id < "$git_folder/rebase-merge/${MARKER}"
    last=
    while IFS= read -r line || [ -n "$line" ]; do
        case $line in "") ;; *) last=$line ;; esac
    done < "$git_folder/rebase-merge/done"
    [ -n "$last" ] || return 0
    set -f
    set -- $last
    shift
    case $1 in -[Cc]) shift ;; esac
    message=$git_folder/${FOLDER}/$id/$1
    [ -f "$message" ] || return 0
    while IFS= read -r line || [ -n "$line" ]; do
        printf '%s\\n' "$line"
    done < "$message" > "$file"
}
put_message`

export function rebaseFolderPath(gitFolder: string, id: string): string {
    return join(gitFolder, FOLDER, id)
}

/** Deletes the files of earlier rebases, unless a rebase is under way. */
export async function removeRebaseFiles(gitFolder: string): Promise<void> {
    if (existsSync(join(gitFolder, 'rebase-merge'))) return
    await rm(join(gitFolder, FOLDER), { recursive: true, force: true })
}

/** Saves a new rebase's list and messages, and returns its id. */
export async function writeRebaseFiles(
    gitFolder: string,
    todo: string,
    messages: ReadonlyMap<string, string>,
    pickedName: string | null
): Promise<string> {
    await removeRebaseFiles(gitFolder)
    const id = randomBytes(8).toString('hex')
    const folder = rebaseFolderPath(gitFolder, id)
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, 'todo'), todo)
    if (pickedName !== null) await writeFile(join(folder, 'onto'), pickedName)
    for (const [commitHash, message] of messages) await writeFile(join(folder, commitHash), message)
    return id
}

/** The folder of the stopped rebase's messages, or null when GitLantern didn't write its list. */
export async function readRebaseFolder(gitFolder: string): Promise<string | null> {
    const id = await readGitFile(gitFolder, join('rebase-merge', MARKER))
    if (id === null || !/^[0-9a-f]+$/.test(id)) return null
    const folder = rebaseFolderPath(gitFolder, id)
    return existsSync(folder) ? folder : null
}

/** The name of the place picked for the stopped rebase of GitLantern's list, or null when none was. */
export async function readPickedName(gitFolder: string): Promise<string | null> {
    const folder = await readRebaseFolder(gitFolder)
    return folder === null ? null : readGitFile(folder, 'onto')
}

const FOLDING = ['squash', 'fixup']

// The commit git stopped at, and the run of squash and fixup commits it is part of.
async function readStoppedRun(gitFolder: string): Promise<{ stopped: TodoLine; run: TodoLine[] } | null> {
    const done = (await readTodo(gitFolder, 'done')).filter((line) => line.command !== 'drop')
    const stopped = done.at(-1)
    if (stopped === undefined) return null
    const left = (await readTodo(gitFolder, 'git-rebase-todo')).filter(
        (line) => !['drop', 'exec', 'break'].includes(line.command)
    )
    // A commit that couldn't start is in both lists.
    if (left[0]?.commitHash === stopped.commitHash) left.shift()
    const targetIndex = done.findLastIndex((line) => !FOLDING.includes(line.command))
    const laterEnd = left.findIndex((line) => !FOLDING.includes(line.command))
    const run = [
        ...done.slice(Math.max(targetIndex, 0)),
        ...left.slice(0, laterEnd === -1 ? left.length : laterEnd)
    ]
    return { stopped, run }
}

// git ends the message of a commit that conflicted with a list of the files, as comments.
const CONFLICT_NOTE = /\n# Conflicts:\n(#\t.*\n?)*\s*$/

/**
 * The message a stopped rebase with GitLantern's list commits next, lines starting with "#" included, or null for any
 * other rebase. That is the new message waiting for the commit or the run it is part of, or else the one it has.
 */
export async function readStoppedMessage(
    repository: GitRepository,
    gitFolder: string
): Promise<string | null> {
    const folder = await readRebaseFolder(gitFolder)
    const stop = folder === null ? null : await readStoppedRun(gitFolder)
    if (folder === null || stop === null) return null
    const { stopped, run } = stop
    // The message under the latest commit of the run includes what every commit up to that one squashes in.
    for (const { commitHash } of [...run].reverse()) {
        if (commitHash === null) continue
        const message = await readFile(join(folder, commitHash), 'utf8').catch(() => null)
        if (message !== null) return message
    }
    // git's own message here lists every commit of the run in comments.
    if (FOLDING.includes(stopped.command)) {
        return readGitOutput(repository, ['show', '-s', '--no-show-signature', '--format=%B', 'HEAD'])
    }
    const message =
        (await readGitFile(gitFolder, join('rebase-merge', 'message'))) ??
        (await readGitFile(gitFolder, 'MERGE_MSG'))
    return message === null ? null : message.replace(CONFLICT_NOTE, '')
}

/**
 * The file of a new message git hasn't committed, after a hook refused it or because the commit changes
 * nothing. Null when the commit at HEAD has no such message waiting, or its message was changed by hand.
 */
export async function findUnappliedMessage(
    repository: GitRepository,
    gitFolder: string
): Promise<string | null> {
    // git keeps the file while HEAD is a commit it made and is waiting to have amended.
    if (!existsSync(join(gitFolder, 'rebase-merge', 'amend'))) return null
    const folder = await readRebaseFolder(gitFolder)
    const stop = folder === null ? null : await readStoppedRun(gitFolder)
    if (folder === null || stop === null) return null
    const { stopped, run } = stop
    if (stopped.commitHash === null) return null
    const file = join(folder, stopped.commitHash)
    if (!existsSync(file)) return null
    const messageOf = (revision: string): Promise<string> =>
        readGitOutput(repository, ['show', '-s', '--no-show-signature', '--format=%B', revision])
    const [atHead, original] = await Promise.all([messageOf('HEAD'), messageOf(run[0].commitHash!)])
    return atHead === original ? file : null
}

/** Makes `message` what git commits with when the rebase carries on. */
export async function saveWaitingMessage(gitFolder: string, message: string): Promise<void> {
    const folder = await readRebaseFolder(gitFolder)
    const stop = folder === null ? null : await readStoppedRun(gitFolder)
    if (folder === null || stop === null) return
    const { stopped, run } = stop
    // git asks again at a squash line that ends the run.
    const asked = [stopped, ...run.filter((line) => line.command === 'squash')]
    for (const { commitHash } of asked) {
        if (commitHash !== null) await writeFile(join(folder, commitHash), message)
    }
}
