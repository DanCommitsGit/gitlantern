import type { SearchAction } from './search-action'

// The order of the rows that aren't menu items, whatever order their components mount in.
const ROW_ORDER = [
    'commit',
    'stage-all',
    'unstage-all',
    'restore-all',
    'amend',
    'soft-reset',
    'fetch-from',
    'pull-from',
    'push-to',
    'change-push-remote',
    'change-upstream',
    'merge-branch',
    'rebase-branch',
    'squash-branch',
    'compare-branch',
    'rename-branch',
    'delete-branch',
    'create-branch',
    'switch-to-commit',
    'branch-from-commit',
    'tag-commit',
    'cherry-pick',
    'revert',
    'reword',
    'squash-commit',
    'drop-commit',
    'rebase-from-commit',
    'fixup-commit',
    'reset-to-commit',
    'copy-commit-hash',
    'show-commit',
    'show-tag',
    'push-tag',
    'delete-tag',
    'show-stash',
    'apply-stash',
    'pop-stash',
    'branch-from-stash',
    'drop-stash',
    'drop-all-stashes',
    'edit-remote',
    'remove-remote',
    'continue',
    'skip',
    'abort',
    'remaining-commits',
    'run-again',
    'show-output',
    'stop-command',
    'add-remote',
    'clone'
] as const

export type RowId = (typeof ROW_ORDER)[number]

// The order of the headings before anything is typed. The stopped operation's heading comes before these, and a heading
// that isn't listed comes after them.
const HEADING_ORDER = [
    'Changes',
    'Repository',
    'Branch',
    'Commit',
    'Tags',
    'Stashes',
    'View',
    'File',
    'Edit',
    'Window'
]

const OPERATION_ROWS: readonly RowId[] = [
    'continue',
    'skip',
    'abort',
    'remaining-commits',
    'run-again',
    'show-output',
    'stop-command'
]

/** The rows with their headings in browsing order. Rows under one heading keep their order. */
export function orderByHeading(actions: readonly SearchAction[]): SearchAction[] {
    const placeOf = ({ id, heading }: SearchAction): number => {
        if (OPERATION_ROWS.includes(id as RowId)) return -1
        const place = HEADING_ORDER.indexOf(heading)
        return place === -1 ? HEADING_ORDER.length : place
    }
    return actions.toSorted((first, second) => placeOf(first) - placeOf(second))
}

/** The menu items in menu bar order, then the other rows. */
export function orderActions(
    menuItems: readonly SearchAction[],
    rows: readonly SearchAction[]
): SearchAction[] {
    const placeOf = ({ id }: SearchAction): number => ROW_ORDER.indexOf(id as RowId)
    return [...menuItems, ...rows.toSorted((first, second) => placeOf(first) - placeOf(second))]
}
