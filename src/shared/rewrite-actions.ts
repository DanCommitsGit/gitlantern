import type { GitAction } from './git-actions'
import { shortHashOf } from './short-hash'

interface RewrittenShape {
    // The first parent of the oldest commit to rewrite; null when that is the first commit.
    parentHash: string | null
    hasMerge: boolean
    // Whether other branches move too; null when there is none that could.
    movesOtherBranches: boolean | null
    // Where the commits are rebased onto, whether merges are kept, and whether git's setting would keep them.
    onto?: { name: string; keepsMerges: boolean; gitKeepsMerges: boolean; leavesOffOlder: boolean }
    // The command run after every commit, or null or absent for none.
    afterEveryCommit?: string | null
}

/** What someone would type to rewrite a commit. */
export function rewriteTypedArguments({
    parentHash,
    hasMerge,
    movesOtherBranches,
    onto,
    afterEveryCommit
}: RewrittenShape): string[] {
    let mergeFlags = hasMerge ? ['--rebase-merges'] : []
    if (onto !== undefined) {
        const isSetAlready = onto.keepsMerges === onto.gitKeepsMerges
        mergeFlags = isSetAlready ? [] : [onto.keepsMerges ? '--rebase-merges' : '--no-rebase-merges']
    }
    return [
        'rebase',
        '-i',
        ...mergeFlags,
        // Said either way, because rebase.updateRefs decides when neither is given.
        ...(movesOtherBranches === null ? [] : [movesOtherBranches ? '--update-refs' : '--no-update-refs']),
        ...(afterEveryCommit ? ['-x', afterEveryCommit] : []),
        ...(onto === undefined ? [] : [...(onto.leavesOffOlder ? ['--onto'] : []), onto.name]),
        ...(onto === undefined || onto.leavesOffOlder
            ? [parentHash === null ? '--root' : shortHashOf(parentHash)]
            : [])
    ]
}

export interface BranchMove {
    name: string
    oldHash: string
    newHash: string
}

// Moves HEAD, or the current branch, and `branchMoves` in one transaction with one reflog message. Nothing moves unless
// every ref still points where it did.
export function moveHeadAction({
    typedArguments,
    reflogMessage,
    oldHeadHash,
    newHeadHash,
    branchMoves
}: {
    typedArguments: string[]
    reflogMessage: string
    oldHeadHash: string
    newHeadHash: string
    branchMoves: BranchMove[]
}): GitAction {
    const updates = [
        `update HEAD ${newHeadHash} ${oldHeadHash}`,
        ...branchMoves.map(({ name, oldHash, newHash }) => `update refs/heads/${name} ${newHash} ${oldHash}`)
    ]
    return {
        typedArguments,
        gitArguments: ['update-ref', '-m', reflogMessage, '--stdin'],
        stdin: updates.map((update) => `${update}\n`).join(''),
        differsFromTyped: true
    }
}
