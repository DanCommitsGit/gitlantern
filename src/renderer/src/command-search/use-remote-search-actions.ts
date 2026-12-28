import type { Remote } from '../../../shared/repository-types'
import { useSettings } from '../settings/settings-context'
import type { RemoteActions } from '../use-remote-actions'
import { remoteSearchActions } from './remote-actions'
import { useSearchActions } from './use-search-actions'

interface RemoteSearchState {
    remotes: Remote[]
    actions: RemoteActions
    lockReason: string | null
}

/** Lists what can be done with remotes in Search commands. Null until the repository is read. */
export function useRemoteSearchActions(state: RemoteSearchState | null): void {
    const { remoteUrlRules } = useSettings().settings
    useSearchActions(
        state &&
            (() =>
                remoteSearchActions({
                    remotes: state.remotes,
                    urlRules: remoteUrlRules,
                    isRunning: state.actions.isRunning,
                    lockReason: state.lockReason,
                    fetch: state.actions.fetch,
                    openEdit: state.actions.openEdit,
                    openRemove: state.actions.openRemove
                }))
    )
}
