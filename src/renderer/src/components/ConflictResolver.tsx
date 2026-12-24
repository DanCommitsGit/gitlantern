import { useMemo, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import {
    conflictCountOf,
    joinConflictText,
    parseConflictText,
    type ConflictText
} from '../../../shared/conflict-text'
import { stageFilesAction } from '../../../shared/git-actions'
import type { ConflictFile } from '../../../shared/repository-types'
import { previewAction } from '../command-preview'
import type { ConflictSides } from '../conflict-sides'
import { GLOSSARY, type GlossaryEntry } from '../glossary'
import { useSettings } from '../settings/settings-context'
import { useStaging } from '../use-staging'
import { CommandButton } from './CommandButton'
import { ConflictBlocks } from './ConflictBlocks'
import { ConflictFileMessage } from './ConflictFileMessage'
import { ConflictPanes } from './ConflictPanes'
import { FilePath } from './FilePath'
import { Hint } from './Hint'

interface ConflictResolverProps {
    path: string
    conflict: ConflictFile
    sides: ConflictSides
    runCommand(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null>
    reportError(error: unknown): void
}

function conflictsLeftText(count: number): string {
    if (count === 0) return 'No conflicts left'
    return `${count} ${count === 1 ? 'conflict' : 'conflicts'} left`
}

function TextConflictResolver({
    path,
    conflict,
    sides,
    reportError
}: Omit<ConflictResolverProps, 'conflict' | 'runCommand'> & {
    conflict: Extract<ConflictFile, { kind: 'text' }>
}): React.JSX.Element {
    const staging = useStaging()
    const { conflictLayout } = useSettings().settings
    const fileText = useMemo(
        () => parseConflictText(conflict.text, conflict.markerSize),
        [conflict.text, conflict.markerSize]
    )
    // Null until a side is picked or the text is edited; until then the resolver follows the file on disk.
    const [editedText, setEditedText] = useState<ConflictText | null>(null)
    const conflictText = editedText ?? fileText

    async function markResolved(): Promise<void> {
        try {
            await window.api.writeConflictFile(path, joinConflictText(conflictText))
        } catch (error) {
            reportError(error)
            return
        }
        staging.stageFiles([path])
    }

    return (
        <>
            <div className="pane-head">
                <FilePath path={path} className="font-mono text-code" />
                {sides.isRebase && (
                    <span className="text-small font-normal text-ink-3">
                        <Hint entry={rebaseSidesEntry(sides)}>Ours and theirs in a rebase</Hint>
                    </span>
                )}
                <span className="text-small font-normal text-ink-3">
                    {conflictsLeftText(conflictCountOf(conflictText))}
                </span>
                <CommandButton
                    className="button"
                    preview={previewAction(
                        stageFilesAction([path]),
                        'Saves the file as shown here and marks its conflict as resolved'
                    )}
                    onClick={() => void markResolved()}
                >
                    Mark as resolved
                </CommandButton>
            </div>
            {conflictLayout === 'three-panes' ? (
                <ConflictPanes
                    conflictText={conflictText}
                    ours={conflict.ours}
                    theirs={conflict.theirs}
                    sides={sides}
                    onChange={setEditedText}
                />
            ) : (
                <ConflictBlocks conflictText={conflictText} sides={sides} onChange={setEditedText} />
            )}
        </>
    )
}

function rebaseSidesEntry(sides: ConflictSides): GlossaryEntry {
    if (sides.isMerge) return GLOSSARY.sidesInInteractiveRebaseMerge
    return sides.isInPlace ? GLOSSARY.sidesInInteractiveRebase : GLOSSARY.sidesInRebase
}

/** Takes the place of the diff for a file with a conflict. */
export function ConflictResolver(props: ConflictResolverProps): React.JSX.Element {
    const { path, conflict } = props
    return (
        <section className="pane min-w-0 flex-1">
            {conflict.kind === 'text' ? (
                // A rebase can stop again on the same file, where edits to the earlier conflict don't belong.
                <TextConflictResolver
                    key={JSON.stringify([path, conflict.ours, conflict.theirs])}
                    {...props}
                    conflict={conflict}
                />
            ) : (
                <>
                    <div className="pane-head">
                        <FilePath path={path} className="font-mono text-code" />
                    </div>
                    <ConflictFileMessage
                        path={path}
                        conflict={conflict}
                        sides={props.sides}
                        runCommand={props.runCommand}
                    />
                </>
            )}
        </section>
    )
}
