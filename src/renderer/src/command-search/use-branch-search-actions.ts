import type { Remote } from '../../../shared/repository-types'
import { branchSearchActions, switchDetails, type BranchActionsState } from './branch-actions'
import { branchRemoteActions } from './branch-remote-actions'
import { useMenuDetails, useSearchActions } from './use-search-actions'

type BranchSearchState = Omit<BranchActionsState, 'remoteBranches'> & { remotes: Remote[] }

const withRemoteBranches = (state: BranchSearchState): BranchActionsState => ({
    ...state,
    remoteBranches: state.remotes.flatMap((remote) => remote.branches)
})

/** Lists what can be done with branches in Search commands. Null until the repository is read. */
export function useBranchSearchActions(state: BranchSearchState | null): void {
    useSearchActions(
        state &&
            (() => [
                ...branchRemoteActions(state.menu, state.lockReason),
                ...branchSearchActions(withRemoteBranches(state))
            ])
    )
    useMenuDetails(state && (() => [['switchBranch', switchDetails(withRemoteBranches(state))]]))
}
