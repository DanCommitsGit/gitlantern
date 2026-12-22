import type { GitAction } from './git-actions'
import { shortHashOf } from './short-hash'

interface RewrittenShape {
    // The first parent of the oldest commit to rewrite; null when that is the first commit.
    parentHash: string | null
    hasMerge: boolean
}

/** What someone would type to rewrite a commit. */
export function rewriteTypedArguments({ parentHash, hasMerge }: RewrittenShape): string[] {
    return [
        'rebase',
        '-i',
        ...(hasMerge ? ['--rebase-merges'] : []),
        parentHash === null ? '--root' : shortHashOf(parentHash)
    ]
}

// Moves HEAD, or the current branch, to the rewritten commits. Fails if HEAD no longer points to `oldHeadHash`.
export function rewriteAction(
    request: RewrittenShape & { reflogMessage: string; oldHeadHash: string; newHeadHash: string }
): GitAction {
    return {
        typedArguments: rewriteTypedArguments(request),
        gitArguments: [
            'update-ref',
            '-m',
            request.reflogMessage,
            'HEAD',
            request.newHeadHash,
            request.oldHeadHash
        ],
        differsFromTyped: true
    }
}
