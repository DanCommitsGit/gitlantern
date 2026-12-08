import { AlertDialog } from '@base-ui/react/alert-dialog'
import { branchJoinAction, formatCommand } from '../../../shared/git-actions'
import type { RepositoryStatus } from '../../../shared/repository-types'
import { stashBeforeJoinAction } from '../../../shared/stash-before-switch'
import { refusedJoinTitle } from '../branch-join-text'
import type { BlockedJoin } from '../use-branch-joining'
import { DimWindowControls } from './DimWindowControls'

interface BlockedJoinDialogProps {
    blockedJoin: BlockedJoin
    status: RepositoryStatus
    currentBranchName: string
    onStashAndJoin(): void
    onClose(): void
}

export function BlockedJoinDialog({
    blockedJoin,
    status,
    currentBranchName,
    onStashAndJoin,
    onClose
}: BlockedJoinDialogProps): React.JSX.Element {
    const { request, overwrittenPaths } = blockedJoin
    const commands = [
        stashBeforeJoinAction(status, overwrittenPaths, request.join),
        branchJoinAction(request)
    ].map((action) => formatCommand(action.typedArguments))

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onClose()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">
                        {refusedJoinTitle(request, currentBranchName)}
                    </AlertDialog.Title>
                    <div className="output">{blockedJoin.output}</div>
                    <div className="command-box whitespace-pre-wrap">{commands.join('\n')}</div>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button button-quiet">Close</AlertDialog.Close>
                        <button className="button button-primary" type="button" onClick={onStashAndJoin}>
                            Stash and {request.join}
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
