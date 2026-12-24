import { countOf } from '../../shared/count-text'
import type { ReflogMove } from '../../shared/reflog-types'
import { shortHashOf } from '../../shared/short-hash'

function refName(name: string): string {
    return /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(name) ? shortHashOf(name) : name
}

function quoted(text: string): string {
    return `“${text}”`
}

function resetTitle(move: ReflogMove, branch: string): string {
    const { reset } = move
    if (reset?.removed === 0 && reset.added === 0) return `Reset ${branch}`
    if (reset?.removed && reset.added === 0) return `Reset ${branch} back ${countOf(reset.removed, 'commit')}`
    if (reset?.added && reset.removed === 0)
        return `Reset ${branch} forward ${countOf(reset.added, 'commit')}`
    return `Reset ${branch} to ${shortHashOf(move.commit.hash)}`
}

function rebaseTitle(step: string, isPull: boolean, branch: string): string {
    if (step === 'finish') return isPull ? `Pulled and rebased ${branch}` : `Rebased ${branch}`
    if (step === 'abort') return `Aborted a rebase of ${branch}`
    return 'Rebase in progress'
}

type Rule = [pattern: RegExp, titleOf: (match: RegExpExecArray, move: ReflogMove, branch: string) => string]

// The messages git writes, and the ones GitLantern writes.
const RULES: Rule[] = [
    [/^commit \(initial\): (.*)$/, (match) => `Made the first commit ${quoted(match[1])}`],
    [/^commit \(amend\): (.*)$/, (match) => `Amended ${quoted(match[1])}`],
    [/^reword: (.*)$/, (match) => `Reworded ${quoted(match[1])}`],
    [/^squash: (.*)$/, (match) => `Squashed into ${quoted(match[1])}`],
    [/^drop: (.*)$/, (match) => `Dropped ${quoted(match[1])}`],
    [/^(?:cherry-pick|commit \(cherry-pick\)): (.*)$/, (match) => `Cherry-picked ${quoted(match[1])}`],
    [/^revert: Revert "(.*)"$/, (match) => `Reverted ${quoted(match[1])}`],
    [/^(?:commit(?: \(merge\))?|revert): (.*)$/, (match) => `Committed ${quoted(match[1])}`],
    [/^reset: /, (_match, move, branch) => resetTitle(move, branch)],
    [
        /^checkout: moving from (\S+) to (\S+)$/,
        (match) => `Switched from ${refName(match[1])} to ${refName(match[2])}`
    ],
    [
        /^(undo|redo): moving from (\S+) to (\S+)$/,
        (match) => `${match[1] === 'undo' ? 'Undo' : 'Redo'}: switched from ${match[2]} to ${match[3]}`
    ],
    [/^(undo|redo): /, (match) => (match[1] === 'undo' ? 'Undo' : 'Redo')],
    [
        /^(rebase|pull)\b[^:(]*\((\w+)\)/,
        (match, _move, branch) => rebaseTitle(match[2], match[1] === 'pull', branch)
    ],
    // Git writes "fast-forward" in a remote branch's reflog and "Fast-forward" in HEAD's.
    [/^(?:fetch|pull)\b.*: fast-forward$/, (_match, move) => `Fetched ${quoted(move.commit.subject)}`],
    [/^(?:fetch|pull)\b.*: forced-update$/, (_match, _move, branch) => `Fetched a force push to ${branch}`],
    [/^update by push$/, (_match, move) => `Pushed ${quoted(move.commit.subject)}`],
    [/^pull\b/, (_match, move) => (move.branchName === null ? 'Pulled' : `Pulled into ${move.branchName}`)],
    [
        /^merge (\S+):/,
        (match, move) =>
            move.branchName === null ? `Merged ${match[1]}` : `Merged ${match[1]} into ${move.branchName}`
    ],
    [/^clone: /, () => 'Cloned the repository'],
    [/^branch: Created from HEAD$/, (_match, _move, branch) => `Created ${branch}`],
    [/^branch: Created from (.+)$/, (match, _move, branch) => `Created ${branch} from ${refName(match[1])}`],
    [/^branch: Reset to /, (_match, move, branch) => `Reset ${branch} to ${shortHashOf(move.commit.hash)}`],
    [
        /^Branch: renamed refs\/heads\/(\S+) to refs\/heads\/(\S+)$/,
        (match) => `Renamed ${match[1]} to ${match[2]}`
    ],
    [/^fetch\b/, (_match, _move, branch) => `Fetched ${branch}`]
]

/** What a move did, in words. A message with no wording here is shown as git wrote it. */
export function moveTitle(move: ReflogMove): string {
    if (move.message === '') return `Moved to ${quoted(move.commit.subject)}`
    for (const [pattern, titleOf] of RULES) {
        const match = pattern.exec(move.message)
        if (match !== null) return titleOf(match, move, move.branchName ?? 'HEAD')
    }
    return move.message
}

export interface ListedMove {
    // Stays the same when newer moves are added.
    id: string
    move: ReflogMove
}

function withIds(moves: readonly ReflogMove[]): ListedMove[] {
    const seen = new Map<string, number>()
    const listed: ListedMove[] = []
    for (let index = moves.length - 1; index >= 0; index--) {
        const move = moves[index]
        const base = JSON.stringify([move.time, move.commit.hash, move.message])
        const occurrence = seen.get(base) ?? 0
        seen.set(base, occurrence + 1)
        listed.push({ id: `${base}#${occurrence}`, move })
    }
    return listed.reverse()
}

/** The moves to list. With `lostOnly`, each lost commit once, as the oldest move that reached the commit. */
export function listedMoves(moves: readonly ReflogMove[], lostOnly: boolean): ListedMove[] {
    const listed = withIds(moves)
    if (!lostOnly) return listed
    const oldestOfCommit = new Map<string, ListedMove>()
    for (const entry of listed) if (entry.move.isLost) oldestOfCommit.set(entry.move.commit.hash, entry)
    const kept = new Set(oldestOfCommit.values())
    return listed.filter((entry) => kept.has(entry))
}
