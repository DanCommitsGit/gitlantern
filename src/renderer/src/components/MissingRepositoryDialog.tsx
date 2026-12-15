import { AlertDialog } from '@base-ui/react/alert-dialog'
import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'
import { DimWindowControls } from './DimWindowControls'

interface MissingRepositoryDialogProps {
    // The path of the recent repository whose folder is gone.
    path: string
    onOpenFolder(folder: string): void
    onRemoved(): void
    onClose(): void
}

export function MissingRepositoryDialog({
    path,
    onOpenFolder,
    onRemoved,
    onClose
}: MissingRepositoryDialogProps): React.JSX.Element {
    async function chooseNewLocation(): Promise<void> {
        try {
            const folder = await window.api.chooseFolder()
            if (folder === null) return
            await window.api.relocateRecentRepository(path, folder)
            onClose()
            onOpenFolder(folder)
        } catch (error) {
            raiseNotification('error', errorMessage(error))
        }
    }

    async function remove(): Promise<void> {
        try {
            await window.api.removeRecentRepository(path)
            onRemoved()
            onClose()
        } catch (error) {
            raiseNotification('error', errorMessage(error))
        }
    }

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onClose()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">Folder not found</AlertDialog.Title>
                    <p className="font-mono text-small break-all text-ink-2">{path}</p>
                    <p>Choose where the folder is now, or remove the repository from the recent list.</p>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button button-quiet">Cancel</AlertDialog.Close>
                        <button className="button" type="button" onClick={() => void remove()}>
                            Remove from list
                        </button>
                        <button
                            className="button button-primary"
                            type="button"
                            onClick={() => void chooseNewLocation()}
                        >
                            Choose new location…
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
