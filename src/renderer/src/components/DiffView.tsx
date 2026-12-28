import { useRef } from 'react'
import type { FileChange, FileDiff } from '../../../shared/repository-types'
import { pathLabelOf } from '../changed-files'
import type { DiffViewMode } from '../../../shared/settings'
import {
    DIFF_OPTIONS_INLINE_MIN_WIDTH,
    fileSourcePreview,
    IGNORE_WHITESPACE_LABEL,
    PATCH_BLOCKED_BY_WHITESPACE,
    SPLIT_MIN_WIDTH,
    WHOLE_FILE_LABEL,
    WORD_WRAP_LABEL
} from '../diff-view-mode'
import { useSettings } from '../settings/settings-context'
import { useDiffContext, type DiffContext } from '../use-diff-context'
import { LineTokensContext, useDiffHighlight } from '../use-diff-highlight'
import { useElementWidth } from '../use-element-width'
import { DiffHunks, type HunkActions } from './DiffHunks'
import { DiffMessage } from './DiffMessage'
import { DiffOptions, type DiffOption } from './DiffOptions'
import { DiffViewButtons } from './DiffViewButtons'
import { FilePath } from './FilePath'
import { ContextMenu } from './ContextMenu'
import type { PopupMenuItem } from '../popup-menu-item'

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
    context,
    mode,
    wrapLines,
    hunkActions,
    onShowLarge
}: {
    diff: FileDiff
    context: DiffContext
    mode: DiffViewMode
    wrapLines: boolean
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
                    blockedReason={diff.ignoresWhitespace ? PATCH_BLOCKED_BY_WHITESPACE : null}
                    pieces={context.pieces}
                    newSource={diff.newSource}
                    wrapLines={wrapLines}
                    onReveal={context.reveal}
                />
            )
        case 'whitespace-only':
            return (
                <DiffMessage
                    title="Only whitespace changed"
                    message={`Turn off ${IGNORE_WHITESPACE_LABEL} to see the changes.`}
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
    // The file named above the diff, whose path picks the language its code is colored as. null when nothing is
    // selected, which shows the children instead.
    file: FileChange | null
    // Adds ", staged" or ", unstaged" to the file name; left out for a diff that is neither.
    staged?: boolean
    // The right-click menu of the file name above the diff; none when empty.
    titleMenuItems?: PopupMenuItem[]
    diff: FileDiff | null
    onShowLarge(): void
    // What the hunk buttons do, or null when the diff can't be changed here.
    hunkActions?: HunkActions | null
    // The git command that reads this diff, for the options' command previews.
    diffCommand?: 'diff' | 'show'
    children?: React.ReactNode
}

export function DiffView({
    file,
    staged,
    titleMenuItems = [],
    diff,
    onShowLarge,
    hunkActions = null,
    diffCommand = 'diff',
    children
}: DiffViewProps): React.JSX.Element {
    const paneRef = useRef<HTMLElement>(null)
    const paneWidth = useElementWidth(paneRef)
    const { settings, saveSetting } = useSettings()
    const chosenMode = settings.diffViewMode
    const splitFits = paneWidth >= SPLIT_MIN_WIDTH
    const shownMode = chosenMode === 'split' && !splitFits ? 'unified' : chosenMode
    const context = useDiffContext(diff, settings.showWholeFile)
    const tokensOf = useDiffHighlight(file?.path ?? null, diff)

    const stagedText = staged === undefined ? '' : staged ? ', staged' : ', unstaged'
    // A renamed file shows both of its paths, as "old → new".
    const titleText =
        file === null ? null : file.originalPath ? (
            <span className="centered-label -my-1 flex-1 py-1 font-mono text-code">
                {pathLabelOf(file)}
                {stagedText}
            </span>
        ) : (
            <FilePath path={file.path} className="font-mono text-code">
                {stagedText}
            </FilePath>
        )

    function chooseMode(mode: DiffViewMode): void {
        saveSetting('diffViewMode', mode)
    }

    const options: DiffOption[] = [
        {
            label: IGNORE_WHITESPACE_LABEL,
            checked: settings.ignoreWhitespace,
            preview: {
                typedCommand: `git ${diffCommand} -w`,
                explanation: 'Compares lines without counting spaces and tabs.'
            },
            onChange: (checked) => saveSetting('ignoreWhitespace', checked)
        },
        {
            label: WHOLE_FILE_LABEL,
            checked: settings.showWholeFile,
            preview: fileSourcePreview(
                diff?.kind === 'text' ? diff.newSource : null,
                "Reads the file's new version to show all of it with the changes marked."
            ),
            onChange: (checked) => saveSetting('showWholeFile', checked)
        },
        {
            label: WORD_WRAP_LABEL,
            checked: settings.wrapDiffLines,
            preview: null,
            onChange: (checked) => saveSetting('wrapDiffLines', checked)
        }
    ]

    return (
        <section className="pane min-w-0 flex-1" ref={paneRef}>
            {titleText === null ? (
                children
            ) : (
                <>
                    <div className="pane-head">
                        {titleMenuItems.length === 0 ? (
                            titleText
                        ) : (
                            <ContextMenu items={titleMenuItems}>{titleText}</ContextMenu>
                        )}
                        {diff?.kind === 'text' && (
                            <DiffViewButtons
                                shownMode={shownMode}
                                splitFits={splitFits}
                                onChoose={chooseMode}
                            />
                        )}
                        {(diff?.kind === 'text' || diff?.kind === 'whitespace-only') && (
                            <DiffOptions
                                options={options}
                                isInline={paneWidth >= DIFF_OPTIONS_INLINE_MIN_WIDTH}
                            />
                        )}
                    </div>
                    {diff && (
                        <LineTokensContext value={tokensOf}>
                            <DiffContent
                                diff={diff}
                                context={context}
                                mode={shownMode}
                                wrapLines={settings.wrapDiffLines}
                                hunkActions={hunkActions}
                                onShowLarge={onShowLarge}
                            />
                        </LineTokensContext>
                    )}
                </>
            )}
        </section>
    )
}
