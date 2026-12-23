// git's list of what a stopped rebase still has to do, as stretches that commits can be moved within.
import type { RemainingLine } from '../../shared/remaining-commits'
import { SHORT_COMMANDS } from './rebase-todo'
import { shownCommand } from './running-command'

const COMMIT_COMMANDS = ['pick', 'reword', 'edit', 'squash', 'fixup', 'drop']
// Lines that aren't shown.
const HIDDEN_COMMANDS = ['label', 'reset', 'update-ref', 'noop']

export interface TodoEntry {
    command: string
    // With the full commit hash.
    text: string
    // null for a line that names no commit.
    commitHash: string | null
    // The -C or -c of a fixup or merge line.
    option: '-C' | '-c' | null
}

/** A label, update-ref or other line that isn't shown, which stays with the commit before it. */
export interface HiddenEntry {
    entry: TodoEntry
    // Its place among the hidden lines of the whole list.
    position: number
    // Whether a command, such as exec, is between it and the commit before it.
    isAfterCommand: boolean
}

export interface TodoUnit {
    line: RemainingLine
    // The line in git's list, and for a merge the one that brings back its hand changes after it.
    entries: TodoEntry[]
    hidden: HiddenEntry[]
}

export interface Segment {
    // The `reset` line before the segment, or null.
    opener: TodoEntry | null
    // Hidden lines before the first commit or merge.
    head: HiddenEntry[]
    // Hand changes of the stopped merge, which come before everything else.
    fixed: TodoEntry[]
    units: TodoUnit[]
    // Labels after the last commit, which stay at the end.
    tail: HiddenEntry[]
}

// The word of a commit line that names the commit, or -1 when the line names none.
function commitWordIndex(command: string, words: string[]): number {
    if (command === 'merge') return words[1] === '-C' || words[1] === '-c' ? 2 : -1
    if (!COMMIT_COMMANDS.includes(command)) return -1
    return words[1] === '-C' || words[1] === '-c' ? 2 : 1
}

function lineWords(text: string): string[] {
    return text
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '' && !line.startsWith('#'))
}

/** The commit names in a list, which can be short, for the caller to resolve. */
export function commitNamesIn(todo: string): string[] {
    return lineWords(todo).flatMap((line) => {
        const words = line.split(/\s+/)
        const index = commitWordIndex(SHORT_COMMANDS[words[0]] ?? words[0], words)
        return index === -1 ? [] : [words[index]]
    })
}

export function parseEntries(todo: string, fullHashes: ReadonlyMap<string, string>): TodoEntry[] {
    return lineWords(todo).map((line) => {
        const words = line.split(/\s+/)
        const command = SHORT_COMMANDS[words[0]] ?? words[0]
        const index = commitWordIndex(command, words)
        const commitHash = index === -1 ? null : fullHashes.get(words[index])!
        const [, verb, rest] = /^(\S+)(.*)$/.exec(line)!
        let text = `${SHORT_COMMANDS[verb] ?? verb}${rest}`
        if (index !== -1) text = text.replace(words[index], commitHash!)
        return {
            command,
            text,
            commitHash,
            option: words[1] === '-C' || words[1] === '-c' ? words[1] : null
        }
    })
}

/**
 * The list cut at each reset and merge. `handHashes` are the commits that bring back a merge's hand changes, and
 * `lineOf` is what a commit line shows.
 */
export function toSegments(
    entries: readonly TodoEntry[],
    handHashes: ReadonlySet<string>,
    lineOf: (entry: TodoEntry) => RemainingLine
): Segment[] {
    const newSegment = (opener: TodoEntry | null): Segment => ({
        opener,
        head: [],
        fixed: [],
        units: [],
        tail: []
    })
    const segments = [newSegment(null)]
    const listed = new Set<string>()
    let commandCount = 0
    let position = 0
    // The last commit or merge of the segment, and whether a command follows it.
    let owner: TodoUnit | null = null
    let isAfterCommand = false

    for (const entry of entries) {
        let segment = segments.at(-1)!
        const { command, commitHash } = entry
        if (command === 'reset') {
            segments.push(newSegment(entry))
            owner = null
            isAfterCommand = false
            continue
        }
        if (HIDDEN_COMMANDS.includes(command)) {
            const hidden = { entry, position: position++, isAfterCommand }
            ;(owner?.hidden ?? segment.head).push(hidden)
            continue
        }
        if (commitHash !== null && handHashes.has(commitHash)) {
            const merge = segment.units.at(-1)
            if (merge?.line.kind === 'merge') merge.entries.push(entry)
            else segment.fixed.push(entry)
            continue
        }
        const isCommit = commitHash !== null && !listed.has(commitHash)
        if (!isCommit) {
            const id = `command-${++commandCount}`
            const { text } = entry
            segment.units.push({
                line:
                    command === 'exec'
                        ? { kind: 'command', id, text, command: shownCommand(text.slice('exec '.length)) }
                        : { kind: 'command', id, text },
                entries: [entry],
                hidden: []
            })
            isAfterCommand = true
            continue
        }
        listed.add(commitHash)
        if (command === 'merge') {
            segment = newSegment(null)
            segments.push(segment)
        }
        owner = {
            line: command === 'merge' ? { kind: 'merge', commitHash } : lineOf(entry),
            entries: [entry],
            hidden: []
        }
        isAfterCommand = false
        segment.units.push(owner)
    }

    for (const segment of segments) {
        const last = segment.units.findLast((unit) => unit.line.kind !== 'command')
        const holder = last?.hidden ?? segment.head
        segment.tail = holder.filter((hidden) => hidden.entry.command === 'label')
        const rest = holder.filter((hidden) => hidden.entry.command !== 'label')
        holder.splice(0, holder.length, ...rest)
    }
    return segments
}
