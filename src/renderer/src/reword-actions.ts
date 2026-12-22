import { createContext } from 'react'

/** What offering to reword a commit needs. */
export interface RewordActions {
    // Why the commit can't be reworded; null if it can or git hasn't answered yet.
    blockedReason(commitHash: string): string | null
    // Asks git whether the commit can be reworded.
    readBlock(commitHash: string): void
    // Opens the Reword dialog.
    open(commitHash: string): void
}

export const RewordContext = createContext<RewordActions>({
    blockedReason: () => null,
    readBlock: () => {},
    open: () => {}
})
