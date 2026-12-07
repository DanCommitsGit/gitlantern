import { AlertDialog } from '@base-ui/react/alert-dialog'
import { formatCommand, switchAction, switchTargetLabel } from '../../../shared/git-actions'
import type { RepositoryStatus } from '../../../shared/repository-types'
import { stashBeforeSwitchAction } from '../../../shared/stash-before-switch'
import type { BlockedSwitch } from '../use-branch-switching'
import { DimWindowControls } from './DimWindowControls'

function overwriteSentence({ target, overwrittenPaths }: BlockedSwitch): string {
    const targetLabel = switchTargetLabel(target)
    return overwrittenPaths.length === 1
        ? `${targetLabel} has a different ${overwrittenPaths[0]}, and you've changed that file.`
        : `${targetLabel} has different versions of ${overwrittenPaths.length} files you've changed.`
}

interface OverwrittenChangesDialogProps {
    blockedSwitch: BlockedSwitch
    status: RepositoryStatus
    onStashAndSwitch(): void
    onStay(): void
}

export function OverwrittenChangesDialog({
    blockedSwitch,
    status,
    onStashAndSwitch,
    onStay
}: OverwrittenChangesDialogProps): React.JSX.Element {
    const commands = [
        stashBeforeSwitchAction(status, blockedSwitch.overwrittenPaths),
        switchAction(blockedSwitch.target)
    ].map((action) => formatCommand(action.typedArguments))

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onStay()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">
                        Your changes would be overwritten
                    </AlertDialog.Title>
                    <AlertDialog.Description>
                        {overwriteSentence(blockedSwitch)} Git won&apos;t switch until those changes are out
                        of the way.
                    </AlertDialog.Description>
                    <div className="output">{blockedSwitch.output}</div>
                    <div className="command-box whitespace-pre-wrap">{commands.join('\n')}</div>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button button-quiet">Stay here</AlertDialog.Close>
                        <button className="button button-primary" type="button" onClick={onStashAndSwitch}>
                            Stash and switch
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
