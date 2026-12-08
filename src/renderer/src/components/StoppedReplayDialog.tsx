import { AlertDialog } from '@base-ui/react/alert-dialog'
import { abortCommitReplayAction, formatCommand } from '../../../shared/git-actions'
import { shortHashOf } from '../../../shared/short-hash'
import type { StoppedReplay } from '../use-commit-actions'
import { DimWindowControls } from './DimWindowControls'

const REPLAY_NAMES = { 'cherry-pick': 'Cherry-pick', revert: 'Revert' }

interface StoppedReplayDialogProps {
    stoppedReplay: StoppedReplay
    onAbort(): void
    onGoToChanges(): void
}

export function StoppedReplayDialog({
    stoppedReplay,
    onAbort,
    onGoToChanges
}: StoppedReplayDialogProps): React.JSX.Element {
    const name = REPLAY_NAMES[stoppedReplay.replay]
    const abortCommand = formatCommand(abortCommitReplayAction(stoppedReplay.replay).typedArguments)

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onGoToChanges()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">
                        {name} of {shortHashOf(stoppedReplay.commitHash)} stopped
                        {stoppedReplay.hasConflicts ? ' on a conflict' : ''}
                    </AlertDialog.Title>
                    <div className="output">{stoppedReplay.output}</div>
                    <div className="command-box">{abortCommand}</div>
                    <div className="flex items-center justify-end gap-2">
                        <button className="button" type="button" onClick={onAbort}>
                            Abort {stoppedReplay.replay}
                        </button>
                        <button className="button button-primary" type="button" onClick={onGoToChanges}>
                            Go to Changes
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
