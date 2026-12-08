import { useRef } from 'react'
import type { FileDiff } from '../../../shared/repository-types'
import type { DiffViewMode } from '../../../shared/settings'
import { SPLIT_MIN_WIDTH } from '../diff-view-mode'
import { useSettings } from '../settings/settings-context'
import { useElementWidth } from '../use-element-width'
import { DiffHunks, type HunkActions } from './DiffHunks'
import { DiffMessage } from './DiffMessage'
import { DiffViewButtons } from './DiffViewButtons'
import { RowMenu, type RowMenuItem } from './RowMenu'

function noContentChangeMessage(details: string): React.JSX.Element {
    const similarity = /similarity index (\d+)%/.exec(details)
    if (similarity) {
        return (
            <DiffMessage
                title={`Renamed, ${similarity[1]}% the same`}
                message="The file's contents didn't change."
                details={details}
            />
        )
    }
    if (details.includes('new mode')) {
        return (
            <DiffMessage title="File mode changed" message="The contents are the same." details={details} />
        )
    }
    return <DiffMessage title="Empty file" message="This file has no contents." />
}

function DiffContent({
    diff,
    mode,
    hunkActions,
    onShowLarge
}: {
    diff: FileDiff
    mode: DiffViewMode
    hunkActions: HunkActions | null
    onShowLarge(): void
}): React.JSX.Element {
    switch (diff.kind) {
        case 'text':
            return (
                <DiffHunks
                    hunks={diff.hunks}
                    reachesEndOfFile={diff.reachesEndOfFile}
                    mode={mode}
                    hunkActions={hunkActions}
                />
            )
        case 'binary':
            return (
                <DiffMessage
                    title="Binary file changed"
                    message="Git can't show what changed in this file."
                    details={diff.details}
                />
            )
        case 'no-content-change':
            return noContentChangeMessage(diff.details)
        case 'too-large':
            return (
                <DiffMessage
                    title={`Large diff: ${diff.lineCount.toLocaleString()} lines`}
                    message="Not shown until you ask, to keep the app responsive."
                >
                    <button className="button self-start" type="button" onClick={onShowLarge}>
                        Show anyway
                    </button>
                </DiffMessage>
            )
        case 'conflict':
            return (
                <DiffMessage
                    title="This file has a conflict"
                    message="Fix it in your editor, then stage the file."
                />
            )
    }
}

interface DiffViewProps {
    // null when nothing is selected, which shows the children instead.
    title: string | null
    // The right-click menu of the file name above the diff; none when empty.
    titleMenuItems?: RowMenuItem[]
    diff: FileDiff | null
    onShowLarge(): void
    // What the hunk buttons do, or null when the diff can't be changed here.
    hunkActions?: HunkActions | null
    children?: React.ReactNode
}

export function DiffView({
    title,
    titleMenuItems = [],
    diff,
    onShowLarge,
    hunkActions = null,
    children
}: DiffViewProps): React.JSX.Element {
    const paneRef = useRef<HTMLElement>(null)
    const paneWidth = useElementWidth(paneRef)
    const { settings, saveSetting } = useSettings()
    const chosenMode = settings.diffViewMode
    const splitFits = paneWidth >= SPLIT_MIN_WIDTH
    const shownMode = chosenMode === 'split' && !splitFits ? 'unified' : chosenMode

    const titleText = <span className="min-w-0 flex-1 truncate font-mono text-code">{title}</span>

    function chooseMode(mode: DiffViewMode): void {
        saveSetting('diffViewMode', mode)
    }

    return (
        <section className="pane min-w-0 flex-1" ref={paneRef}>
            {title === null ? (
                children
            ) : (
                <>
                    <div className="pane-head">
                        {titleMenuItems.length === 0 ? (
                            titleText
                        ) : (
                            <RowMenu items={titleMenuItems}>{titleText}</RowMenu>
                        )}
                        {diff?.kind === 'text' && (
                            <DiffViewButtons
                                shownMode={shownMode}
                                splitFits={splitFits}
                                onChoose={chooseMode}
                            />
                        )}
                    </div>
                    {diff && (
                        <DiffContent
                            diff={diff}
                            mode={shownMode}
                            hunkActions={hunkActions}
                            onShowLarge={onShowLarge}
                        />
                    )}
                </>
            )}
        </section>
    )
}
