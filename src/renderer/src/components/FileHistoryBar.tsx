import { History } from 'lucide-react'
import { blameAction } from '../../../shared/git-actions'
import { shortHashOf } from '../../../shared/short-hash'
import { previewAction, type CommandPreview } from '../command-preview'
import type { FileHistoryView } from '../file-history'
import { CommandButton } from './CommandButton'
import { DismissButton } from './DismissButton'
import { TextTooltip } from './TextTooltip'

interface FileHistoryBarProps {
    path: string
    // The commit the history was read back from, when it isn't on the current branch.
    startHash: string | null
    view: FileHistoryView
    onChooseView(view: FileHistoryView): void
    onClose(): void
}

const VIEW_LABELS: Record<FileHistoryView, string> = { diff: 'Diff', blame: 'Blame' }

function viewPreview(view: FileHistoryView, path: string): CommandPreview {
    return view === 'blame'
        ? previewAction(blameAction(path, null, false), 'Shows which commit last changed each line')
        : { typedCommand: 'git show', explanation: 'Shows what the selected commit changed' }
}

export function FileHistoryBar({
    path,
    startHash,
    view,
    onChooseView,
    onClose
}: FileHistoryBarProps): React.JSX.Element {
    return (
        <div className="flex flex-none items-center gap-2 border-b border-line p-3">
            <History className="size-4 flex-none text-ink-2" aria-hidden="true" />
            {/* Cut from the start, so the file name stays in view. */}
            <span className="centered-label flex-1 text-left font-mono text-code [direction:rtl]">
                <bdi>{path}</bdi>
            </span>
            {startHash !== null && (
                <TextTooltip text={`${shortHashOf(startHash)} isn't on the current branch.`}>
                    <span className="flex min-h-[1lh] flex-none items-center">
                        <span className="centered-label text-small text-ink-2">
                            Up to {shortHashOf(startHash)}
                        </span>
                    </span>
                </TextTooltip>
            )}
            <div className="segmented" role="group" aria-label="File history view">
                {(['diff', 'blame'] as const).map((viewName) => (
                    <CommandButton
                        key={viewName}
                        preview={viewPreview(viewName, path)}
                        aria-pressed={viewName === view}
                        onClick={() => onChooseView(viewName)}
                    >
                        {VIEW_LABELS[viewName]}
                    </CommandButton>
                ))}
            </div>
            <DismissButton label="Close file history" onClick={onClose} />
        </div>
    )
}
