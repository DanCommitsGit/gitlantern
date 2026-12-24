import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { RebaseAction, RebaseCommitLine } from '../../shared/rebase-list'
import { readGitFile } from './read-git-file'
import { parseTodo } from './rebase-todo'

// The "lines" file of a rebase's folder: what the person chose for each commit, which git's list can't always say.
const FILE = 'lines'

export interface SavedLine extends Pick<RebaseCommitLine, 'action' | 'message'> {
    // The command git's list was given for the commit.
    written: string
}

export async function writeSavedLines(
    folder: string,
    lines: readonly { commitHash: string; action: RebaseAction; message: RebaseCommitLine['message'] }[],
    todo: string
): Promise<void> {
    const written = new Map(parseTodo(todo).map((line) => [line.commitHash, line.command]))
    const saved = lines.flatMap(({ commitHash, action, message }) => {
        const command = written.get(commitHash)
        return command === undefined ? [] : [[commitHash, { action, message, written: command }]]
    })
    await writeFile(join(folder, FILE), JSON.stringify(Object.fromEntries(saved)))
}

export async function readSavedLines(folder: string | null): Promise<Map<string, SavedLine>> {
    const text = folder === null ? null : await readGitFile(folder, FILE)
    return new Map(text === null ? [] : Object.entries(JSON.parse(text) as Record<string, SavedLine>))
}

/** The action and message for a commit of git's list: what was chosen, unless the list was changed since. */
export function chosenLine(
    commitHash: string,
    command: string,
    saved: ReadonlyMap<string, SavedLine>
): Pick<RebaseCommitLine, 'action' | 'message'> {
    const line = saved.get(commitHash)
    return line?.written === command
        ? { action: line.action, message: line.message }
        : { action: command as RebaseAction, message: null }
}
