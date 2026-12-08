import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useEffect, useState, type FormEvent } from 'react'
import { createBranchAtAction, formatCommand, type BranchAtRequest } from '../../../shared/git-actions'
import type { Branch } from '../../../shared/repository-types'
import { shortHashOf } from '../../../shared/short-hash'
import { DimWindowControls } from './DimWindowControls'

const NAME_CHECK_DELAY_MILLISECONDS = 150

interface CreateBranchDialogProps {
    commitHash: string
    branches: Branch[]
    onCreate(request: BranchAtRequest): void
    onCancel(): void
}

export function CreateBranchDialog({
    commitHash,
    branches,
    onCreate,
    onCancel
}: CreateBranchDialogProps): React.JSX.Element {
    const [name, setName] = useState('')
    const [switchToBranch, setSwitchToBranch] = useState(true)
    // Git's verdict on the last name checked; null until the first check finishes.
    const [checkedName, setCheckedName] = useState<{ name: string; isValid: boolean } | null>(null)

    const trimmedName = name.trim()
    const isTaken = branches.some((branch) => branch.name === trimmedName)
    const isInvalid = checkedName?.name === trimmedName && !checkedName.isValid
    const request: BranchAtRequest = { name: trimmedName, commitHash, switchToBranch }
    const canCreate =
        trimmedName !== '' && checkedName?.name === trimmedName && checkedName.isValid && !isTaken

    useEffect(() => {
        if (trimmedName === '') return
        let isCurrent = true
        const timer = setTimeout(() => {
            window.api.isValidBranchName(trimmedName).then(
                (isValid) => isCurrent && setCheckedName({ name: trimmedName, isValid }),
                () => isCurrent && setCheckedName({ name: trimmedName, isValid: false })
            )
        }, NAME_CHECK_DELAY_MILLISECONDS)
        return () => {
            isCurrent = false
            clearTimeout(timer)
        }
    }, [trimmedName])

    function create(event: FormEvent): void {
        event.preventDefault()
        if (canCreate) onCreate(request)
    }

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <form className="flex flex-col gap-3.5" onSubmit={create}>
                        <AlertDialog.Title className="text-title">
                            Create branch at {shortHashOf(commitHash)}
                        </AlertDialog.Title>
                        <div className="flex flex-col gap-1">
                            <label className="text-label text-ink-2" htmlFor="branch-name">
                                Name
                            </label>
                            <input
                                className="input font-mono"
                                id="branch-name"
                                value={name}
                                autoFocus
                                aria-invalid={isTaken || isInvalid}
                                aria-describedby="branch-name-problem"
                                onChange={(event) => setName(event.target.value)}
                            />
                            <span
                                id="branch-name-problem"
                                className="text-small text-danger"
                                aria-live="polite"
                            >
                                {isTaken
                                    ? `A branch named ${trimmedName} already exists`
                                    : isInvalid
                                      ? "Git doesn't allow this name"
                                      : ''}
                            </span>
                        </div>
                        <label className="flex items-center gap-2 text-ink-2">
                            <input
                                type="checkbox"
                                checked={switchToBranch}
                                onChange={(event) => setSwitchToBranch(event.target.checked)}
                            />
                            Switch to the new branch
                        </label>
                        <span className="command-box">
                            {trimmedName === ''
                                ? switchToBranch
                                    ? 'git switch -c'
                                    : 'git branch'
                                : formatCommand(createBranchAtAction(request).typedArguments)}
                        </span>
                        <div className="flex items-center justify-end gap-2">
                            <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                            <button className="button button-primary" type="submit" disabled={!canCreate}>
                                Create branch
                            </button>
                        </div>
                    </form>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
