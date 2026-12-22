import { isNewUnstagedFile } from '../../shared/file-status'
import type { FileChange } from '../../shared/repository-types'
import { countOf } from '../../shared/count-text'

export interface RestoreText {
    title: string
    buttonLabel: 'Restore' | 'Discard'
    description: string
    // The paths git restore runs on; new files go to the trash instead.
    trackedPaths: string[]
}

export function restoreTextOf(changes: FileChange[], trashName: string): RestoreText {
    const newCount = changes.filter((change) => isNewUnstagedFile(change.status)).length
    // A renamed file's new path is a new file, and git restores the old path.
    const trackedPaths = changes.flatMap((change) => {
        if (!isNewUnstagedFile(change.status)) return [change.path]
        return change.status === 'R' && change.originalPath !== undefined ? [change.originalPath] : []
    })

    if (changes.length === 1) {
        // A single new file has nothing to restore, so the dialog offers Discard.
        return newCount === 1
            ? {
                  title: `Discard ${changes[0].path}?`,
                  buttonLabel: 'Discard',
                  description: [
                      `This new file will be moved to the ${trashName}.`,
                      ...trackedPaths.map((path) => `${path} will be restored.`)
                  ].join(' '),
                  trackedPaths
              }
            : {
                  title: `Restore ${changes[0].path}?`,
                  buttonLabel: 'Restore',
                  description: 'Your unstaged changes to this file will be lost.',
                  trackedPaths
              }
    }
    return {
        title: `Restore ${countOf(changes.length, 'file')}?`,
        buttonLabel: 'Restore',
        description: [
            ...(trackedPaths.length > 0
                ? [`Your unstaged changes to ${countOf(trackedPaths.length, 'file')} will be lost.`]
                : []),
            ...(newCount > 0 ? [`${countOf(newCount, 'new file')} will be moved to the ${trashName}.`] : [])
        ].join(' '),
        trackedPaths
    }
}

/** The Restore dialog's text for one hunk of a file, or for `lineCount` of its lines. */
export function restorePatchTextOf(
    path: string,
    lineCount: number | null
): { title: string; description: string } {
    return {
        title: `Restore ${lineCount === null ? 'this hunk' : countOf(lineCount, 'line')} in ${path}?`,
        description: 'These unstaged changes will be lost.'
    }
}
