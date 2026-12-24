import { tagSearchActions, type TagActionsState } from './tag-actions'
import { useSearchActions } from './use-search-actions'

/** Lists what can be done with tags in Search commands. Null until the repository is read. */
export function useTagSearchActions(state: TagActionsState | null): void {
    useSearchActions(state && (() => tagSearchActions(state)))
}
