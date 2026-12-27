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

export function rebaseStepOf(message: string): string | null {
    return REBASE_STEP.exec(message)?.[1] ?? null
}

// Git 2.38 writes this for an abort in HEAD's reflog, without naming the branch.
const ABORT_WITHOUT_BRANCH = /^(?:rebase|pull)\b[^:(]*\(abort\): updating HEAD$/

// Whether a finish or abort came from HEAD's reflog, which has the start too. A branch's reflog has only the finish.
function endsRebaseOfHead(message: string): boolean {
    return message.includes('returning to') || ABORT_WITHOUT_BRANCH.test(message)
}

/** Whether git wrote the entry for the rebase itself, as opposed to a command run while the rebase was paused. */
export function isRebaseEntry(message: string): boolean {
    return rebaseStepOf(message) !== null || /^rebase\b[^:]*: fast-forward$/.test(message)
}

/**
 * The entries in groups, newest first: all of a rebase's own entries are one group, and every other entry is a group of
 * its own. In HEAD's reflog a rebase is a start, an entry for each replayed commit and a finish or abort. A branch's
 * reflog has only the finish. What was done while a rebase was paused, such as a commit, is not part of the rebase's
 * group, and comes after it.
 */
export function groupedByRebase<Entry extends { message: string }>(entries: readonly Entry[]): Entry[][] {
    const groups: Entry[][] = []
    for (let index = 0; index < entries.length; index++) {
        const entry = entries[index]
        const group = [entry]
        groups.push(group)
        const step = rebaseStepOf(entry.message)
        if (step === null || step === 'start') continue
        const isEnd = step === 'finish' || step === 'abort'
        if (isEnd && !endsRebaseOfHead(entry.message)) continue
        const startIndex = entries.findIndex(
            (older, olderIndex) => olderIndex > index && rebaseStepOf(older.message) === 'start'
        )
        if (startIndex === -1) continue
        const hasOtherEnd = entries
            .slice(index + 1, startIndex)
            .some((between) => ['finish', 'abort'].includes(rebaseStepOf(between.message) ?? ''))
        if (hasOtherEnd) continue
        for (const between of entries.slice(index + 1, startIndex)) {
            if (isRebaseEntry(between.message)) group.push(between)
            else groups.push([between])
        }
        group.push(entries[startIndex])
        index = startIndex
    }
    return groups
}

/** True when the oldest of `entries` belong to a rebase whose start is older than all of them. */
export function endsInsideRebase(entries: readonly { message: string }[]): boolean {
    const oldestStep = entries.findLast((entry) => rebaseStepOf(entry.message) !== null)
    if (oldestStep === undefined) return false
    const step = rebaseStepOf(oldestStep.message)
    if (step === 'start') return false
    return !(step === 'finish' || step === 'abort') || endsRebaseOfHead(oldestStep.message)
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
        // An abort leaves HEAD on the branch that was rebased.
        if (rebased !== null || ABORT_WITHOUT_BRANCH.test(message)) {
            rebasedBranchName = rebased?.[1] ?? branchName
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
