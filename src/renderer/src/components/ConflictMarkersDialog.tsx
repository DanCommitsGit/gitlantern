import { AlertDialog } from '@base-ui/react/alert-dialog'
import type { BlockedStaging } from '../use-staging'
import { DimWindowControls } from './DimWindowControls'

interface ConflictMarkersDialogProps {
    blocked: BlockedStaging
    onKeepEditing(): void
}

export function ConflictMarkersDialog({
    blocked,
    onKeepEditing
}: ConflictMarkersDialogProps): React.JSX.Element {
    const { paths } = blocked

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onKeepEditing()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title break-all">
                        {paths.length === 1
                            ? `${paths[0]} still has conflict markers`
                            : `${paths.length} files still have conflict markers`}
                    </AlertDialog.Title>
                    <AlertDialog.Description>
                        {paths.length === 1
                            ? 'Staging marks the conflict resolved with the markers left in.'
                            : 'Staging marks the conflicts resolved with the markers left in.'}
                    </AlertDialog.Description>
                    {paths.length > 1 && (
                        <ul className="font-mono text-code break-all">
                            {paths.map((path) => (
                                <li key={path}>{path}</li>
                            ))}
                        </ul>
                    )}
                    <div className="command-box whitespace-pre-wrap">{blocked.command}</div>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Keep editing</AlertDialog.Close>
                        <button className="button" type="button" onClick={blocked.stageAnyway}>
                            Stage anyway
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
