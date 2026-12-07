import { AlertDialog } from '@base-ui/react/alert-dialog'
import { abortBranchJoinAction, formatCommand } from '../../../shared/git-actions'
import { abortPreview } from '../branch-join-previews'
import { joinTitle } from '../branch-join-text'
import type { StoppedJoin } from '../use-branch-joining'
import { CommandButton } from './CommandButton'
import { DimWindowControls } from './DimWindowControls'

interface StoppedJoinDialogProps {
    stoppedJoin: StoppedJoin
    currentBranchName: string
    onAbort(): void
    onGoToChanges(): void
}

export function StoppedJoinDialog({
    stoppedJoin,
    currentBranchName,
    onAbort,
    onGoToChanges
}: StoppedJoinDialogProps): React.JSX.Element {
    const { join } = stoppedJoin.request

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onGoToChanges()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">
                        {joinTitle(stoppedJoin.request, currentBranchName)} stopped
                        {stoppedJoin.hasConflicts ? ' on a conflict' : ''}
                    </AlertDialog.Title>
                    <div className="output">{stoppedJoin.output}</div>
                    <div className="command-box">
                        {formatCommand(abortBranchJoinAction(join).typedArguments)}
                    </div>
                    <div className="flex items-center justify-end gap-2">
                        <CommandButton className="button" preview={abortPreview(join)} onClick={onAbort}>
                            Abort {join}
                        </CommandButton>
                        <button className="button button-primary" type="button" onClick={onGoToChanges}>
                            Go to Changes
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
