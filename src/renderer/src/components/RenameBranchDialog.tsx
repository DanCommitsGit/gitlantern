import { useEffect, useState } from 'react'
import { renameBranchAction } from '../../../shared/git-actions'
import type { Branch } from '../../../shared/repository-types'
import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'
import { BranchNameDialog } from './BranchNameDialog'

interface RenameBranchDialogProps {
    branchName: string
    branches: Branch[]
    onRename(newName: string): void
    onCancel(): void
}

export function RenameBranchDialog({
    branchName,
    branches,
    onRename,
    onCancel
}: RenameBranchDialogProps): React.JSX.Element {
    const [remoteBranch, setRemoteBranch] = useState<string | null>(null)

    useEffect(() => {
        let isCurrent = true
        window.api.readRemoteBranchOf(branchName).then(
            (readRemoteBranch) => isCurrent && setRemoteBranch(readRemoteBranch),
            (error) => raiseNotification('error', errorMessage(error))
        )
        return () => {
            isCurrent = false
        }
    }, [branchName])

    return (
        <BranchNameDialog
            title={`Rename branch ${branchName}`}
            initialName={branchName}
            branches={branches}
            note={remoteBranch === null ? undefined : `${remoteBranch} keeps its name.`}
            submitLabel="Rename"
            actionOf={(newName) => renameBranchAction(branchName, newName)}
            onSubmit={onRename}
            onCancel={onCancel}
        />
    )
}
