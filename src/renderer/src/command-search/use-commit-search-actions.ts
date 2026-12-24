import { useEffect, useRef } from 'react'
import { commitSearchActions, type CommitSearchState } from './commit-steps'
import { useSearchActions } from './use-search-actions'

const stateListeners = new Set<() => void>()

/**
 * Calls `listener` whenever a commit's row may have changed, such as when git answers whether the commit can be
 * rewritten. Returns a function that stops the calls.
 */
export function subscribeToCommitState(listener: () => void): () => void {
    stateListeners.add(listener)
    return () => stateListeners.delete(listener)
}

/** Lists the actions on a commit in Search commands. A null state lists none. */
export function useCommitSearchActions(state: CommitSearchState | null): void {
    const latestState = useRef(state)
    useEffect(() => {
        latestState.current = state
        stateListeners.forEach((listener) => listener())
    })
    useSearchActions(state && (() => commitSearchActions(state, () => latestState.current ?? state)))
}
