import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useId, useState, type FormEvent } from 'react'
import { formatCommand, type GitAction } from '../../../shared/git-actions'
import type { Branch } from '../../../shared/repository-types'
import { useNameValidity } from '../use-name-validity'
import { DimWindowControls } from './DimWindowControls'

interface BranchNameDialogProps {
    title: string
    // The name the field starts with, selected. Submitting it unchanged isn't allowed.
    initialName: string
    branches: Branch[]
    // A sentence under the name field.
    note?: string
    // More fields under the name field, such as a checkbox.
    children?: React.ReactNode
    submitLabel: string
    actionOf(branchName: string): GitAction
    onSubmit(branchName: string): void
    onCancel(): void
}

// Asks for a new branch name, checked against existing branches and git's naming rules as it's typed.
export function BranchNameDialog({
    title,
    initialName,
    branches,
    note,
    children,
    submitLabel,
    actionOf,
    onSubmit,
    onCancel
}: BranchNameDialogProps): React.JSX.Element {
    const [name, setName] = useState(initialName)
    const fieldId = useId()
    const trimmedName = name.trim()
    const isNameValid = useNameValidity(trimmedName, window.api.isValidBranchName)
    const isTaken = trimmedName !== initialName && branches.some((branch) => branch.name === trimmedName)
    const canSubmit = trimmedName !== '' && trimmedName !== initialName && isNameValid === true && !isTaken

    function submit(event: FormEvent): void {
        event.preventDefault()
        if (canSubmit) onSubmit(trimmedName)
    }

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <form className="flex flex-col gap-3.5" onSubmit={submit}>
                        <AlertDialog.Title className="text-title">{title}</AlertDialog.Title>
                        <div className="flex flex-col gap-1">
                            <label className="text-label text-ink-2" htmlFor={fieldId}>
                                Name
                            </label>
                            <input
                                className="input font-mono"
                                id={fieldId}
                                value={name}
                                autoFocus
                                aria-invalid={isTaken || isNameValid === false}
                                aria-describedby={`${fieldId}-problem`}
                                onFocus={(event) => event.target.select()}
                                onChange={(event) => setName(event.target.value)}
                            />
                            <span
                                id={`${fieldId}-problem`}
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
                        {children}
                        {note !== undefined && <AlertDialog.Description>{note}</AlertDialog.Description>}
                        <span className="command-box">
                            {formatCommand(actionOf(trimmedName || '<name>').typedArguments)}
                        </span>
                        <div className="flex items-center justify-end gap-2">
                            <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                            <button className="button button-primary" type="submit" disabled={!canSubmit}>
                                {submitLabel}
                            </button>
                        </div>
                    </form>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
