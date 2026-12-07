import type { CommandRecord } from '../../../shared/command-record'
import {
    checkoutSideAction,
    removeFilesAction,
    stageFilesAction,
    type ConflictSide
} from '../../../shared/git-actions'
import type { ConflictFile } from '../../../shared/repository-types'
import { previewAction, previewActions } from '../command-preview'
import { sideNameOf, type ConflictSides } from '../conflict-sides'
import { useStaging } from '../use-staging'
import { CommandButton } from './CommandButton'
import { DiffMessage } from './DiffMessage'

interface ConflictFileMessageProps {
    path: string
    conflict: Exclude<ConflictFile, { kind: 'text' }>
    sides: ConflictSides
    runCommand(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null>
}

// "main", or "Ours" for a side with no name.
function capitalizedNameOf(sides: ConflictSides, side: ConflictSide): string {
    const name = sideNameOf(sides, side)
    return sides[side] === null ? name[0].toUpperCase() + name.slice(1) : name
}

/** A conflict the resolver can't show line by line, with buttons that keep or delete the whole file. */
export function ConflictFileMessage({
    path,
    conflict,
    sides,
    runCommand
}: ConflictFileMessageProps): React.JSX.Element {
    const staging = useStaging()

    async function keepSide(side: ConflictSide): Promise<void> {
        const record = await runCommand(() => window.api.checkoutConflictSide([path], side))
        if (record?.exitCode === 0) staging.stageFiles([path])
    }

    const deleteButton = (
        <CommandButton
            className="button"
            preview={previewAction(
                removeFilesAction([path]),
                'Deletes the file and marks the conflict as resolved'
            )}
            onClick={() => void runCommand(() => window.api.removeFiles([path]))}
        >
            Delete
        </CommandButton>
    )

    if (conflict.kind === 'binary') {
        return (
            <DiffMessage
                title="Can't show this file as text"
                message="Pick which side's version of the whole file to keep."
            >
                <div className="flex gap-2">
                    {(['ours', 'theirs'] as const).map((side) => (
                        <CommandButton
                            key={side}
                            className="button"
                            preview={previewActions(
                                [checkoutSideAction(side, [path]), stageFilesAction([path])],
                                `Keeps the version from ${sideNameOf(sides, side)} and marks the conflict as resolved`
                            )}
                            onClick={() => void keepSide(side)}
                        >
                            Use {sideNameOf(sides, side)}
                        </CommandButton>
                    ))}
                </div>
            </DiffMessage>
        )
    }

    if (conflict.deletedBy === 'both') {
        return (
            <DiffMessage
                title="Both sides deleted this file"
                message="Delete the file to resolve the conflict."
            >
                <div className="flex gap-2">{deleteButton}</div>
            </DiffMessage>
        )
    }

    const keptBy = conflict.deletedBy === 'ours' ? 'theirs' : 'ours'
    return (
        <DiffMessage
            title={`${capitalizedNameOf(sides, conflict.deletedBy)} deleted this file`}
            message={`${capitalizedNameOf(sides, keptBy)} changed it.`}
        >
            <div className="flex gap-2">
                <CommandButton
                    className="button"
                    preview={previewAction(
                        stageFilesAction([path]),
                        'Keeps the file as it is now and marks the conflict as resolved'
                    )}
                    onClick={() => staging.stageFiles([path])}
                >
                    Keep the file
                </CommandButton>
                {deleteButton}
            </div>
        </DiffMessage>
    )
}
