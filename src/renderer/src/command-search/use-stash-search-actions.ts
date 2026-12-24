import type { Stash } from '../../../shared/repository-types'
import { useSettings } from '../settings/settings-context'
import type { StashActions } from '../use-stash-actions'
import { stashSearchActions } from './stash-actions'
import { useSearchActions } from './use-search-actions'

interface StashSearchState {
    stashes: Stash[]
    actions: StashActions
    lockReason: string | null
    show(stash: Stash): void
}

/** Lists what can be done with stashes in Search commands. Null until the repository is read. */
export function useStashSearchActions(state: StashSearchState | null): void {
    const { restageStashedChanges } = useSettings().settings
    useSearchActions(
        state &&
            (() =>
                stashSearchActions({
                    stashes: state.stashes,
                    restagesStaged: restageStashedChanges,
                    isRunning: state.actions.isRunning,
                    lockReason: state.lockReason,
                    show: state.show,
                    apply: state.actions.apply,
                    pop: state.actions.pop,
                    createBranch: state.actions.openBranch,
                    drop: state.actions.openDrop,
                    dropAll: state.actions.openDropAll
                }))
    )
}
