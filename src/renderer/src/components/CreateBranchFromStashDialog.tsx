import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useState, type FormEvent } from 'react'
import { branchFromStashAction, formatCommand, stashNameOf } from '../../../shared/git-actions'
import type { Branch, Stash } from '../../../shared/repository-types'
import { useNameValidity } from '../use-name-validity'
import { DimWindowControls } from './DimWindowControls'

interface CreateBranchFromStashDialogProps {
    stash: Stash
    branches: Branch[]
    onCreate(branchName: string): void
    onCancel(): void
}

export function CreateBranchFromStashDialog({
    stash,
    branches,
    onCreate,
    onCancel
}: CreateBranchFromStashDialogProps): React.JSX.Element {
    const [name, setName] = useState('')
    const trimmedName = name.trim()
    const isNameValid = useNameValidity(trimmedName, window.api.isValidBranchName)
    const isTaken = branches.some((branch) => branch.name === trimmedName)
    const canCreate = trimmedName !== '' && isNameValid === true && !isTaken

    function create(event: FormEvent): void {
        event.preventDefault()
        if (canCreate) onCreate(trimmedName)
    }

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <form className="flex flex-col gap-3.5" onSubmit={create}>
                        <AlertDialog.Title className="text-title">
                            Create branch from {stashNameOf(stash.index)}
                        </AlertDialog.Title>
                        <div className="flex flex-col gap-1">
                            <label className="text-label text-ink-2" htmlFor="stash-branch-name">
                                Name
                            </label>
                            <input
                                className="input font-mono"
                                id="stash-branch-name"
                                value={name}
                                autoFocus
                                aria-invalid={isTaken || isNameValid === false}
                                aria-describedby="stash-branch-name-problem"
                                onChange={(event) => setName(event.target.value)}
                            />
                            <span
                                id="stash-branch-name-problem"
                                className="text-small text-danger"
                                aria-live="polite"
                            >
                                {isTaken
                                    ? `A branch named ${trimmedName} already exists`
                                    : isNameValid === false
                                      ? "Git doesn't allow this name"
                                      : ''}
                            </span>
                        </div>
                        <span className="command-box">
                            {formatCommand(
                                branchFromStashAction(trimmedName || '<name>', stash.index).typedArguments
                            )}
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
