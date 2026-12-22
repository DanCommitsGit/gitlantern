import { AlertDialog } from '@base-ui/react/alert-dialog'
import { TriangleAlert } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { formatCommand, branchJoinAction, type BranchJoinRequest } from '../../../shared/git-actions'
import type { MergePreview } from '../../../shared/gitlantern-api'
import { mergePreview } from '../branch-join-previews'
import { errorMessage } from '../error-message'
import { CommandButton } from './CommandButton'
import { DimWindowControls } from './DimWindowControls'

interface MergeDialogProps {
    branchName: string
    currentBranchName: string
    onMerge(request: BranchJoinRequest): void
    onCancel(): void
}

function ConflictWarning({ paths }: { paths: string[] }): React.JSX.Element {
    return (
        <div className="banner banner-warning flex items-start gap-2">
            <TriangleAlert className="size-4 flex-none" />
            <div className="min-w-0">
                {paths.length === 1
                    ? 'Git expects a conflict in this file:'
                    : 'Git expects conflicts in these files:'}
                <ul className="mt-1 font-mono">
                    {paths.map((path) => (
                        <li key={path}>{path}</li>
                    ))}
                </ul>
            </div>
        </div>
    )
}

export function MergeDialog({
    branchName,
    currentBranchName,
    onMerge,
    onCancel
}: MergeDialogProps): React.JSX.Element {
    const [preview, setPreview] = useState<MergePreview | null>(null)
    const [previewError, setPreviewError] = useState<string | null>(null)
    // null until the checkbox is clicked. Until then, it shows what git's merge.ff setting says.
    const [tickedByUser, setTickedByUser] = useState<boolean | null>(null)
    // null until the preview gives git's message.
    const [message, setMessage] = useState<string | null>(null)

    useEffect(() => {
        let isCurrent = true
        window.api.readMergePreview(branchName).then(
            (readPreview) => {
                if (!isCurrent) return
                setPreview(readPreview)
                setMessage(readPreview.message)
            },
            (error: unknown) => isCurrent && setPreviewError(errorMessage(error))
        )
        return () => {
            isCurrent = false
        }
    }, [branchName])

    const setting = preview?.fastForward ?? 'allowed'
    const isTicked = tickedByUser ?? setting !== 'never'
    const fastForward = !isTicked ? 'never' : setting === 'only' ? 'only' : 'allowed'
    const willFastForward = isTicked && preview?.canFastForward === true
    const isRefused =
        fastForward === 'only' && preview !== null && !preview.canFastForward && !preview.isMerged
    const request: Extract<BranchJoinRequest, { join: 'merge' }> = {
        join: 'merge',
        branchName,
        fastForward,
        message: willFastForward || fastForward === 'only' ? null : (message ?? '')
    }
    const canMerge =
        preview !== null && !preview.isMerged && !isRefused && (willFastForward || message?.trim() !== '')

    function merge(event: FormEvent): void {
        event.preventDefault()
        if (canMerge) onMerge(request)
    }

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <form className="flex flex-col gap-3.5" onSubmit={merge}>
                        <AlertDialog.Title className="text-title">
                            Merge {branchName} into {currentBranchName}
                        </AlertDialog.Title>
                        {previewError !== null && <div className="banner banner-danger">{previewError}</div>}
                        {preview?.isMerged && (
                            <AlertDialog.Description>
                                {currentBranchName} already has every commit from {branchName}.
                            </AlertDialog.Description>
                        )}
                        {preview !== null && (preview.conflictingPaths?.length ?? 0) > 0 && (
                            <ConflictWarning paths={preview.conflictingPaths ?? []} />
                        )}
                        <label className="flex items-center gap-2 text-ink-2">
                            <input
                                type="checkbox"
                                ref={(checkbox) => {
                                    if (checkbox !== null) checkbox.indeterminate = preview === null
                                }}
                                checked={isTicked}
                                disabled={preview === null}
                                onChange={(event) => setTickedByUser(event.target.checked)}
                            />
                            {setting === 'only' ? 'Only fast-forward' : 'Fast-forward if possible'}
                        </label>
                        {isRefused && (
                            <div className="banner banner-warning flex items-start gap-2">
                                <TriangleAlert className="size-4 flex-none" />
                                <div className="min-w-0">
                                    Git settings only allow fast-forward merges. Untick Only fast-forward to
                                    make a merge commit.
                                </div>
                            </div>
                        )}
                        <div className="flex flex-col gap-1">
                            <label className="text-label text-ink-2" htmlFor="merge-message">
                                Message
                            </label>
                            <textarea
                                className="input block resize-none disabled:text-ink-3"
                                id="merge-message"
                                rows={3}
                                value={willFastForward ? '' : (message ?? '')}
                                placeholder={
                                    willFastForward ? 'A fast-forward makes no merge commit' : undefined
                                }
                                disabled={willFastForward || isRefused || message === null}
                                onChange={(event) => setMessage(event.target.value)}
                            />
                        </div>
                        <span className="command-box whitespace-pre-wrap">
                            {formatCommand(branchJoinAction(request).typedArguments)}
                        </span>
                        <div className="flex items-center justify-end gap-2">
                            <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                            <CommandButton
                                className="button button-primary"
                                type="submit"
                                preview={mergePreview(request, currentBranchName)}
                                disabled={!canMerge}
                            >
                                Merge
                            </CommandButton>
                        </div>
                    </form>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
