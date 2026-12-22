import type { GitAction } from './git-actions'
import { shortHashOf } from './short-hash'

interface RewrittenShape {
    // The first parent of the commit to rewrite; null for the first commit.
    parentHash: string | null
    hasMerge: boolean
}

/** What someone would type to reword a commit. */
export function rewordTypedArguments({ parentHash, hasMerge }: RewrittenShape): string[] {
    return [
        'rebase',
        '-i',
        ...(hasMerge ? ['--rebase-merges'] : []),
        parentHash === null ? '--root' : shortHashOf(parentHash)
    ]
}

// Moves HEAD, or the current branch, to the rewritten commits. Fails if HEAD no longer points to `oldHeadHash`.
export function rewordAction(
    request: RewrittenShape & { subject: string; oldHeadHash: string; newHeadHash: string }
): GitAction {
    return {
        typedArguments: rewordTypedArguments(request),
        gitArguments: [
            'update-ref',
            '-m',
            `reword: ${request.subject}`,
            'HEAD',
            request.newHeadHash,
            request.oldHeadHash
        ],
        differsFromTyped: true
    }
}
