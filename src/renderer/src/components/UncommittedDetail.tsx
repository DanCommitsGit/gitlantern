import { useCallback, useMemo, useRef, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import { NOTIFICATION_SOURCES } from '../../../shared/notifications'
import type { FileChange, RepositoryStatus } from '../../../shared/repository-types'
import type { CommitDetailPlace } from '../../../shared/settings'
import { useOpenFileHistory } from '../file-history'
import { changesFileMenuItems } from '../file-menu-items'
import { GLOSSARY, type GlossaryEntry } from '../glossary'
import { resolveSelectedChange, selectedChangeTitleOf, type FileSelection } from '../selected-change'
import { useElementWidth } from '../use-element-width'
import { useSelectedFileDiff, type ReadFileDiff } from '../use-selected-file-diff'
import { ChangedFileList } from './ChangedFileList'
import { DetailPanes } from './DetailPanes'
import { DiffView } from './DiffView'
import { Hint } from './Hint'
import { RestoreDialog } from './RestoreDialog'
import type { RowMenuItem } from './RowMenu'

// Header content width that fits the heading and "Open in Changes View"; narrower shows "Open in Changes".
const FULL_OPEN_LABEL_MIN_WIDTH = 320

interface FileListGroup {
    heading: string
    glossaryEntry: GlossaryEntry
    files: FileChange[]
    staged: boolean
}

interface UncommittedDetailProps {
    status: RepositoryStatus
    place: CommitDetailPlace
    runCommand(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null>
    // Opens Changes, selecting `selection` unless it is null.
    onOpenChanges(selection: FileSelection | null): void
}

/** The changed files of the working tree and index, in the lists Changes shows, without the staging buttons. */
export function UncommittedDetail({
    status,
    place,
    runCommand,
    onOpenChanges
}: UncommittedDetailProps): React.JSX.Element {
    const [selection, setSelection] = useState<FileSelection | null>(null)
    // The files the Restore dialog is open for, or null when it's closed.
    const [changesToRestore, setChangesToRestore] = useState<FileChange[] | null>(null)
    const headerRef = useRef<HTMLDivElement>(null)
    const headerWidth = useElementWidth(headerRef)
    const openFileHistory = useOpenFileHistory()

    const selected = useMemo(() => resolveSelectedChange(status, selection), [status, selection])
    const selectedFiles = useMemo(() => (selected === null ? null : [selected.change]), [selected])
    const isStagedSelected = selected?.staged ?? false
    const readDiff = useCallback<ReadFileDiff>(
        (file, showLarge, ignoreWhitespace) =>
            window.api.readDiff(file, isStagedSelected, showLarge, ignoreWhitespace),
        [isStagedSelected]
    )
    const { diff, showLargeDiff } = useSelectedFileDiff(
        isStagedSelected ? 'staged' : 'unstaged',
        selectedFiles,
        readDiff,
        NOTIFICATION_SOURCES.fileDiff
    )

    const menuItemsOf = (change: FileChange, staged: boolean): RowMenuItem[] =>
        changesFileMenuItems(
            change,
            staged || change.status === 'U' ? null : () => setChangesToRestore([change]),
            openFileHistory
        )

    const conflicts = status.unstaged.filter((change) => change.status === 'U')
    // Like Changes, Conflicts shows only when there is one.
    const groups: FileListGroup[] = [
        ...(conflicts.length > 0
            ? [{ heading: 'Conflicts', glossaryEntry: GLOSSARY.conflicts, files: conflicts, staged: false }]
            : []),
        {
            heading: 'Unstaged',
            glossaryEntry: GLOSSARY.unstaged,
            files: status.unstaged.filter((change) => change.status !== 'U'),
            staged: false
        },
        { heading: 'Staged', glossaryEntry: GLOSSARY.staged, files: status.staged, staged: true }
    ]

    const summary = (
        <div ref={headerRef} className="flex flex-none items-center gap-2 border-b border-line p-3">
            <h2 className="min-w-0 flex-1 truncate text-head">Uncommitted changes</h2>
            <button
                className="button flex-none"
                type="button"
                onClick={() =>
                    onOpenChanges(selected && { path: selected.change.path, staged: selected.staged })
                }
            >
                {headerWidth > 0 && headerWidth < FULL_OPEN_LABEL_MIN_WIDTH
                    ? 'Open in Changes'
                    : 'Open in Changes View'}
            </button>
        </div>
    )

    return (
        <>
            <DetailPanes
                place={place}
                summary={summary}
                files={(className) => (
                    <div className={className}>
                        {groups.map((group) => (
                            <div key={group.heading}>
                                <div className="pane-head">
                                    <span className="min-w-0 flex-1">
                                        <Hint entry={group.glossaryEntry}>{group.heading}</Hint>
                                    </span>
                                    <span className="text-small text-ink-3">{group.files.length}</span>
                                </div>
                                <ChangedFileList
                                    files={group.files}
                                    selectedPath={
                                        selected?.staged === group.staged ? selected.change.path : null
                                    }
                                    className=""
                                    menuItemsOf={(change) => menuItemsOf(change, group.staged)}
                                    onSelect={(path) => setSelection({ path, staged: group.staged })}
                                />
                            </div>
                        ))}
                    </div>
                )}
                diff={
                    <DiffView
                        path={selected?.change.path ?? null}
                        title={selected && selectedChangeTitleOf(selected)}
                        titleMenuItems={
                            selected === null ? [] : menuItemsOf(selected.change, selected.staged)
                        }
                        diff={diff}
                        onShowLarge={showLargeDiff}
                    />
                }
            />
            {changesToRestore !== null && (
                <RestoreDialog
                    changes={changesToRestore}
                    runCommand={runCommand}
                    onClose={() => setChangesToRestore(null)}
                />
            )}
        </>
    )
}
