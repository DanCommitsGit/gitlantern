import { createContext } from 'react'
import { REWRITE_KINDS, type RewriteKind } from '../../shared/rewrite-blocks'

/** What offering to rewrite a commit needs. */
export interface RewriteActions {
    // Why the commit can't be rewritten that way; null if it can or git hasn't answered yet.
    blockedReason(kind: RewriteKind, commitHash: string): string | null
    // Asks git whether the commit can be rewritten that way.
    readBlock(kind: RewriteKind, commitHash: string): void
    // Opens the Reword, Squash or Drop dialog.
    open(kind: RewriteKind, commitHash: string): void
}

export const RewriteContext = createContext<RewriteActions>({
    blockedReason: () => null,
    readBlock: () => {},
    open: () => {}
})

/** Asks git whether the commit can be rewritten, for each kind of rewrite in its menu. */
export function readMenuBlocks({ readBlock }: RewriteActions, commitHash: string): void {
    for (const kind of REWRITE_KINDS) readBlock(kind, commitHash)
}
