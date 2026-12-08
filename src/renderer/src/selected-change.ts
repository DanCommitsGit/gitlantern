import type { PatchOperation } from '../../shared/git-actions'
import type { FileChange, RepositoryStatus } from '../../shared/repository-types'
import { listChangedFiles, pathLabelOf, type ChangedFile } from './changed-files'

export interface FileSelection {
    path: string
    staged: boolean
}

export interface SelectedChange {
    change: FileChange
    staged: boolean
}

// Follows a file to the other list when it's staged or unstaged, and otherwise falls back to the first file.
export function resolveSelectedChange(
    status: RepositoryStatus,
    selection: FileSelection | null
): SelectedChange | null {
    if (selection !== null) {
        const sameList = selection.staged ? status.staged : status.unstaged
        const sameListChange = sameList.find((change) => change.path === selection.path)
        if (sameListChange) return { change: sameListChange, staged: selection.staged }

        const otherList = selection.staged ? status.unstaged : status.staged
        const otherListChange = otherList.find((change) => change.path === selection.path)
        if (otherListChange) return { change: otherListChange, staged: !selection.staged }
    }

    if (status.unstaged.length > 0) return { change: status.unstaged[0], staged: false }
    if (status.staged.length > 0) return { change: status.staged[0], staged: true }
    return null
}

function diffSideOf(file: ChangedFile): SelectedChange {
    return file.unstaged
        ? { change: file.unstaged, staged: false }
        : { change: file.staged as FileChange, staged: true }
}

// In the checkbox list a file shows its staged changes only once it's fully staged.
export function resolveCheckboxSelection(
    status: RepositoryStatus,
    selection: FileSelection | null
): SelectedChange | null {
    const files = listChangedFiles(status)
    const selectedFile = files.find((file) => file.path === selection?.path) ?? files[0]
    return selectedFile === undefined ? null : diffSideOf(selectedFile)
}

/**
 * What the hunk buttons can do with the selected diff. A new file has nothing to restore its lines to, and a conflicted
 * file has no hunks.
 */
export function patchOperationsOf(selected: SelectedChange): PatchOperation[] {
    if (selected.change.status === 'U') return []
    if (selected.staged) return ['unstage']
    return selected.change.status === '?' ? ['stage'] : ['stage', 'restore']
}

/** The file name above the diff, such as "src/app.ts, staged". */
export function selectedChangeTitleOf(selected: SelectedChange): string {
    return `${pathLabelOf(selected.change)}${selected.staged ? ', staged' : ', unstaged'}`
}
