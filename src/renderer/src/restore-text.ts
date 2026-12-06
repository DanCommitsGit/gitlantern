import type { FileChange } from '../../shared/repository-types'

export interface RestoreText {
    title: string
    buttonLabel: 'Restore' | 'Discard'
    description: string
    // The paths git restore runs on; new files go to the trash instead.
    trackedPaths: string[]
}

function countOf(count: number, noun: string): string {
    return `${count} ${noun}${count === 1 ? '' : 's'}`
}

export function restoreTextOf(changes: FileChange[], trashName: string): RestoreText {
    const trackedPaths = changes.filter((change) => change.status !== '?').map((change) => change.path)
    const newCount = changes.length - trackedPaths.length

    if (changes.length === 1) {
        // A single new file has nothing to restore, so the dialog offers Discard.
        return newCount === 1
            ? {
                  title: `Discard ${changes[0].path}?`,
                  buttonLabel: 'Discard',
                  description: `This new file will be moved to the ${trashName}.`,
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
