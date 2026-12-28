import { useState } from 'react'
import { createBranchAtAction, type BranchAtRequest } from '../../../shared/git-actions'
import type { Branch } from '../../../shared/repository-types'
import { shortHashOf } from '../../../shared/short-hash'
import { BranchNameDialog } from './BranchNameDialog'

interface CreateBranchDialogProps {
    commitHash: string
    branches: Branch[]
    // Whether Switch to the new branch starts ticked.
    startsSwitching: boolean
    onCreate(request: BranchAtRequest): void
    onCancel(): void
}

export function CreateBranchDialog({
    commitHash,
    branches,
    startsSwitching,
    onCreate,
    onCancel
}: CreateBranchDialogProps): React.JSX.Element {
    const [switchToBranch, setSwitchToBranch] = useState(startsSwitching)
    const requestOf = (name: string): BranchAtRequest => ({ name, commitHash, switchToBranch })

    return (
        <BranchNameDialog
            title={`Create branch at ${shortHashOf(commitHash)}`}
            initialName=""
            branches={branches}
            submitLabel="Create branch"
            actionOf={(name) => createBranchAtAction(requestOf(name))}
            onSubmit={(name) => onCreate(requestOf(name))}
            onCancel={onCancel}
        >
            <label className="flex min-h-[1lh] items-center gap-2 text-ink-2">
                <input
                    type="checkbox"
                    checked={switchToBranch}
                    onChange={(event) => setSwitchToBranch(event.target.checked)}
                />
                <span className="centered-text">Switch to the new branch</span>
            </label>
        </BranchNameDialog>
    )
}
