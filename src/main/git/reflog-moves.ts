import type { Commit } from '../../shared/history-types'
import { commitOfFields, LOG_FIELDS } from './commit-log'

// `%gd` with `--date=unix` is the ref and the time of the move, such as "HEAD@{1767225600}", and `%gs` is git's message.
export const ENTRY_FIELDS = [...LOG_FIELDS, '%gd', '%gs']

export interface ReflogLogEntry {
    commit: Commit
    message: string
    time: number
}

export function parseReflogEntries(logOutput: string): ReflogLogEntry[] {
    const fields = logOutput.split('\0')
    const entries: ReflogLogEntry[] = []
    for (let start = 0; start + ENTRY_FIELDS.length <= fields.length; start += ENTRY_FIELDS.length) {
        const [selector, message] = fields.slice(start + LOG_FIELDS.length, start + ENTRY_FIELDS.length)
        entries.push({
            commit: commitOfFields(fields.slice(start, start + LOG_FIELDS.length)),
            message,
            time: Number(selector.slice(selector.lastIndexOf('@{') + 2, -1))
        })
    }
    return entries
}

// Such as "rebase (pick): Fix login", "rebase -i (start): checkout main" or "pull --rebase (finish): returning to …".
const REBASE_STEP = /^(?:rebase|pull)\b[^:(]*\((\w+)\)/

function rebaseStepOf(message: string): string | null {
    return REBASE_STEP.exec(message)?.[1] ?? null
}

// An entry git wrote for the rebase itself, as opposed to a command run while the rebase was paused.
function isRebaseEntry(message: string): boolean {
    return rebaseStepOf(message) !== null || /^rebase\b[^:]*: fast-forward$/.test(message)
}

/**
 * The entries, with each rebase's own entries reduced to the newest one. In HEAD's reflog a rebase is a start, an entry
 * for each replayed commit and a finish or abort. A branch's reflog has only the finish. What was done while a rebase
 * was paused, such as a commit, stays.
 */
export function withRebasesCollapsed<Entry extends { message: string }>(entries: readonly Entry[]): Entry[] {
    const collapsed: Entry[] = []
    for (let index = 0; index < entries.length; index++) {
        const entry = entries[index]
        collapsed.push(entry)
        const step = rebaseStepOf(entry.message)
        if (step === null || step === 'start') continue
        const isEnd = step === 'finish' || step === 'abort'
        if (isEnd && !entry.message.includes('returning to')) continue
        const startIndex = entries.findIndex(
            (older, olderIndex) => olderIndex > index && rebaseStepOf(older.message) === 'start'
        )
        if (startIndex === -1) continue
        const hasOtherEnd = entries
            .slice(index + 1, startIndex)
            .some((between) => ['finish', 'abort'].includes(rebaseStepOf(between.message) ?? ''))
        if (hasOtherEnd) continue
        collapsed.push(
            ...entries.slice(index + 1, startIndex).filter((between) => !isRebaseEntry(between.message))
        )
        index = startIndex
    }
    return collapsed
}

const FULL_HASH = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/
const SHORT_HASH = /^[0-9a-f]{7}$/

function branchNameOrNull(name: string): string | null {
    return FULL_HASH.test(name) || SHORT_HASH.test(name) ? null : name
}

/**
 * The branch each entry of HEAD's reflog was on, worked out backward from the branch HEAD is on now, through the
 * switches and renames the reflog recorded. `entries` is newest first.
 */
export function branchNamesOfHeadEntries(
    entries: readonly { message: string }[],
    currentBranchName: string | null
): (string | null)[] {
    let branchName = currentBranchName
    // The branch being rebased, while walking back from the end of a rebase to its start. HEAD is detached in between.
    let rebasedBranchName: string | null = null
    return entries.map(({ message }) => {
        const move = /^(?:checkout|undo|redo): moving from (\S+) to (\S+)$/.exec(message)
        if (move !== null) {
            branchName = branchNameOrNull(move[1])
            return branchNameOrNull(move[2])
        }
        const rename = /^Branch: renamed refs\/heads\/(\S+) to refs\/heads\/(\S+)$/.exec(message)
        if (rename !== null) {
            branchName = rename[1]
            return rename[2]
        }
        const rebased = /returning to refs\/heads\/(\S+)$/.exec(message)
        if (rebased !== null) {
            rebasedBranchName = rebased[1]
            branchName = null
            return rebasedBranchName
        }
        if (rebasedBranchName !== null && rebaseStepOf(message) === 'start') {
            branchName = rebasedBranchName
            rebasedBranchName = null
        }
        return branchName
    })
}
