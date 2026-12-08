import { createBranchFromAction } from '../../../shared/git-actions'
import type { Branch } from '../../../shared/repository-types'
import type { BranchActions } from '../use-branch-actions'
import { BranchNameDialog } from './BranchNameDialog'
import { DeleteBranchDialog } from './DeleteBranchDialog'
import { RenameBranchDialog } from './RenameBranchDialog'

// The open branch dialog, if any.
export function BranchDialogs({
    actions,
    branches
}: {
    actions: BranchActions
    branches: Branch[]
}): React.JSX.Element | null {
    const { dialog } = actions
    if (dialog === null) return null
    const { branchName } = dialog

    switch (dialog.kind) {
        case 'create-from':
            return (
                <BranchNameDialog
                    title={`Create branch from ${branchName}`}
                    initialName=""
                    branches={branches}
                    submitLabel="Create branch"
                    actionOf={(newName) => createBranchFromAction(newName, branchName)}
                    onSubmit={(newName) => actions.createBranchFrom(newName, branchName)}
                    onCancel={actions.closeDialog}
                />
            )
        case 'rename':
            return (
                <RenameBranchDialog
                    branchName={branchName}
                    branches={branches}
                    onRename={(newName) => actions.renameBranch(branchName, newName)}
                    onCancel={actions.closeDialog}
                />
            )
        case 'delete':
            return (
                <DeleteBranchDialog
                    branchName={branchName}
                    onDelete={(force, alsoDeleteRemoteBranch) =>
                        actions.deleteBranch(branchName, force, alsoDeleteRemoteBranch)
                    }
                    onCancel={actions.closeDialog}
                />
            )
    }
}
