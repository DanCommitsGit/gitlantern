import { formatCommand } from '../../shared/git-actions'

export const EDIT_LIST_COMMAND = formatCommand(['rebase', '--edit-todo'])
export const REMAINING_COMMITS_LABEL = 'Remaining commits…'
export const OPEN_REMAINING_EXPLANATION = "Reorder, drop or change the commits this rebase hasn't reached yet"
export const SAVE_REMAINING_EXPLANATION = "Sets what this rebase does with the commits it hasn't reached yet"
export const LIST_BLOCKS_STEPS_TEXT = 'Save or cancel your changes in Remaining commits first'

export function remainingTitle(branchName: string | null): string {
    return branchName === null ? 'Remaining commits' : `Remaining commits in the rebase of ${branchName}`
}
