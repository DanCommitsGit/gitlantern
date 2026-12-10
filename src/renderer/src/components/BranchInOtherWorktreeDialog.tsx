import { AlertDialog } from '@base-ui/react/alert-dialog'
import type { BranchInOtherWorktree } from '../use-branch-switching'
import { DimWindowControls } from './DimWindowControls'

interface BranchInOtherWorktreeDialogProps {
    branchInOtherWorktree: BranchInOtherWorktree
    onOpenFolder(folder: string): void
    onClose(): void
}

export function BranchInOtherWorktreeDialog({
    branchInOtherWorktree,
    onOpenFolder,
    onClose
}: BranchInOtherWorktreeDialogProps): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onClose()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">
                        {branchInOtherWorktree.branchName} is open in another folder
                    </AlertDialog.Title>
                    <AlertDialog.Description>
                        A branch can only be checked out in one folder at a time.
                    </AlertDialog.Description>
                    <div className="output">{branchInOtherWorktree.folder}</div>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button button-quiet">Cancel</AlertDialog.Close>
                        <button
                            className="button button-primary"
                            type="button"
                            onClick={() => onOpenFolder(branchInOtherWorktree.folder)}
                        >
                            Open that folder
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
