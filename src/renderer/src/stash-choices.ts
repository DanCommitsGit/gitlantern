import type { FileChange, FileStatus, RepositoryStatus } from '../../shared/repository-types'
import { listChangedFiles, stagedStateOf, displayedChangeOf } from './changed-files'

/** A file the stash dialog lists. */
export interface StashChoice {
    path: string
    // Null for an ignored file, which git reports no status for.
    status: FileStatus | null
    change: FileChange | null
    isPartlyStaged: boolean
}

// Changed and untracked files, then the ignored ones. Conflicted files are left out, as git can't stash them.
export function stashChoicesOf(status: RepositoryStatus, ignoredPaths: readonly string[]): StashChoice[] {
    const changed = listChangedFiles(status)
        .filter((file) => file.unstaged?.status !== 'U')
        .map((file) => {
            const change = displayedChangeOf(file)
            return {
                path: file.path,
                status: change.status,
                change,
                isPartlyStaged: stagedStateOf(file) === 'partly-staged'
            }
        })
    const ignored = ignoredPaths.map((path) => ({ path, status: null, change: null, isPartlyStaged: false }))
    return [...changed, ...ignored]
}

/** The files ticked when the stash dialog opens without files picked. Ignored files never are. */
export function initialTicksOf(choices: readonly StashChoice[], includeUntracked: boolean): string[] {
    return choices
        .filter((choice) => choice.status !== null && (includeUntracked || choice.status !== '?'))
        .map(({ path }) => path)
}
