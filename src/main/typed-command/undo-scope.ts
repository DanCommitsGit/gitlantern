import type { LineEffect } from '../../shared/typed-command/line-effect'
import { repositoryFileOf } from '../../shared/typed-command/repository-file'
import type { CheckpointScope } from '../undo/checkpoint'
import { everythingScope } from '../undo/undo-scopes'
import { maskSecrets } from './mask-secrets'

const LABEL_LENGTH = 40

export interface TypedUndoScope {
    scope: CheckpointScope
    // Follows "Undo ".
    label: string
}

/** What to read for Undo before a typed line runs, or null when there is nothing Undo could take back. */
export function typedUndoScope(
    effect: LineEffect,
    text: string,
    untrackedPaths: readonly string[]
): TypedUndoScope | null {
    if (effect.onlyReads || effect.isUndoOff) return null
    // git can't read a path outside the repository, and one unreadable path would leave the line with no checkpoint.
    const writtenFiles = effect.writtenFiles.map(repositoryFileOf).filter((path) => path !== null)
    // Masked before cutting, which could split a password from the @ that marks it.
    const shown = maskSecrets(text.trim())
    const characters = [...shown.replace(/\s+/g, ' ')]
    return {
        scope: {
            ...everythingScope([...new Set([...untrackedPaths, ...writtenFiles])]),
            remoteSettings: true,
            // Tags that a fetch or pull brings in stay.
            tags: !effect.fetches
        },
        label:
            characters.length > LABEL_LENGTH
                ? `${characters.slice(0, LABEL_LENGTH - 1).join('')}…`
                : characters.join('')
    }
}
