import { AlertDialog } from '@base-ui/react/alert-dialog'
import { TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { deleteBranchAction, deleteRemoteBranchAction, formatCommand } from '../../../shared/git-actions'
import type { BranchDeletion } from '../../../shared/gitlantern-api'
import { lostCommitsText } from '../branch-deletion-text'
import { errorMessage } from '../error-message'
import { DimWindowControls } from './DimWindowControls'

interface DeleteBranchDialogProps {
    branchName: string
    onDelete(force: boolean, alsoDeleteRemoteBranch: boolean): void
    onCancel(): void
}

export function DeleteBranchDialog({
    branchName,
    onDelete,
    onCancel
}: DeleteBranchDialogProps): React.JSX.Element {
    const [deletion, setDeletion] = useState<BranchDeletion | null>(null)
    const [readError, setReadError] = useState<string | null>(null)
    const [alsoDeleteRemoteBranch, setAlsoDeleteRemoteBranch] = useState(false)

    useEffect(() => {
        let isCurrent = true
        window.api.readBranchDeletion(branchName).then(
            (readDeletion) => isCurrent && setDeletion(readDeletion),
            (error: unknown) => isCurrent && setReadError(errorMessage(error))
        )
        return () => {
            isCurrent = false
        }
    }, [branchName])

    const remoteBranch = deletion?.remoteBranch ?? null
    const willDeleteRemoteBranch = alsoDeleteRemoteBranch && remoteBranch !== null
    const check = willDeleteRemoteBranch ? deletion?.withRemoteBranch : deletion?.localOnly
    const force = check?.isMerged === false
    const commands = [
        ...(willDeleteRemoteBranch
            ? [deleteRemoteBranchAction(remoteBranch.remote, remoteBranch.branchName)]
            : []),
        deleteBranchAction(branchName, force)
    ].map((action) => formatCommand(action.typedArguments))
    const remoteBranchName = remoteBranch && `${remoteBranch.remote}/${remoteBranch.branchName}`

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">Delete branch {branchName}?</AlertDialog.Title>
                    {readError !== null && <div className="banner banner-danger">{readError}</div>}
                    {check && !check.isMerged && (
                        <AlertDialog.Description className="flex items-start gap-2 text-danger">
                            <TriangleAlert className="mt-0.5 size-4 flex-none" aria-hidden="true" />
                            <span>
                                {branchName} isn&apos;t merged into {check.mergedInto}.
                                {check.lostCommitCount > 0 && (
                                    <>
                                        <br />
                                        {lostCommitsText(
                                            check.lostCommitCount,
                                            branchName,
                                            willDeleteRemoteBranch &&
                                                deletion !== null &&
                                                check.lostCommitCount > deletion.localOnly.lostCommitCount
                                                ? remoteBranchName
                                                : null
                                        )}
                                    </>
                                )}
                            </span>
                        </AlertDialog.Description>
                    )}
                    <div className="command-box whitespace-pre-wrap">{commands.join('\n')}</div>
                    {remoteBranchName !== null && (
                        <label className="flex min-h-[1lh] items-center gap-2 text-ink-2">
                            <input
                                type="checkbox"
                                checked={alsoDeleteRemoteBranch}
                                onChange={(event) => setAlsoDeleteRemoteBranch(event.target.checked)}
                            />
                            <span className="centered-text wrap-anywhere">
                                Also delete {remoteBranchName}
                            </span>
                        </label>
                    )}
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                        <button
                            className="button button-danger"
                            type="button"
                            disabled={check === undefined || check === null}
                            onClick={() => onDelete(force, willDeleteRemoteBranch)}
                        >
                            Delete
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
