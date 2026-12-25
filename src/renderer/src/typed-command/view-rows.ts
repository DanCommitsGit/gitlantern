import { shortHashOf } from '../../../shared/short-hash'
import type { CommandView } from '../../../shared/typed-command/command-view'
import type { LogScope } from '../../../shared/history-types'

const HISTORY_LABELS: Record<LogScope, string> = {
    'all-branches': 'Open History, all branches',
    'this-branch': 'Open History, this branch',
    'first-parent': 'Open History, first parent'
}

/** What the row that opens a view says. */
export function viewRowLabel(view: CommandView): string {
    switch (view.kind) {
        case 'history':
            return HISTORY_LABELS[view.scope]
        case 'commits':
            return 'Show these commits in History'
        case 'file-history':
            return `Open the history of ${view.path}`
        case 'blame':
            return `Open Blame for ${view.path}`
        case 'changes':
            return view.list === 'staged' ? 'Open Changes, staged files' : 'Open Changes'
        case 'reflog':
            return 'Open Reflog'
        case 'commit':
            return `Show commit ${shortHashOf(view.revision)}`
        case 'clone':
            return 'Open Clone'
    }
}

/** What the box's bottom line says while the view's row is highlighted. */
export function viewRowExplanation(view: CommandView): string | undefined {
    if (view.kind !== 'file-history') return undefined
    return 'Includes history from before the file was renamed'
}

const SAME_BUTTONS: Record<CommandView['kind'], readonly string[]> = {
    history: ['command:showHistory'],
    commits: ['command:showHistory'],
    'file-history': [],
    blame: [],
    changes: ['command:showChanges'],
    reflog: ['command:showReflog'],
    commit: ['show-commit', 'show-tag'],
    clone: ['clone']
}

/** Whether an app button does what the view's row does. */
export function isSameAsView(view: CommandView, buttonId: string): boolean {
    return SAME_BUTTONS[view.kind].some((id) => buttonId === id || buttonId.startsWith(`${id}:`))
}
