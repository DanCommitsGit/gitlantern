import { REBASE_ACTIONS, type RebaseAction } from '../../shared/rebase-list'
import type { PopupMenuItem } from './popup-menu-item'
import { ACTION_TEXT } from './rebase-list-text'
import { RUN_AFTER_EXPLANATION, RUN_AFTER_KEY, RUN_AFTER_LABEL, runCommandPreview } from './run-command-text'

export function rebaseActionItems(choose: (action: RebaseAction) => void): PopupMenuItem[] {
    return REBASE_ACTIONS.map((action) => ({
        label: ACTION_TEXT[action].label,
        shortcut: ACTION_TEXT[action].key,
        tooltip: ACTION_TEXT[action].explanation,
        preview: null,
        onSelect: () => choose(action)
    }))
}

export function runAfterItem(open: () => void): PopupMenuItem {
    return {
        label: RUN_AFTER_LABEL,
        shortcut: RUN_AFTER_KEY,
        tooltip: RUN_AFTER_EXPLANATION,
        preview: runCommandPreview(RUN_AFTER_EXPLANATION),
        startsGroup: true,
        onSelect: open
    }
}

/** The action a letter key stands for, or undefined. */
export function rebaseActionOfKey(key: string): RebaseAction | undefined {
    return REBASE_ACTIONS.find((action) => ACTION_TEXT[action].key === key.toUpperCase())
}
