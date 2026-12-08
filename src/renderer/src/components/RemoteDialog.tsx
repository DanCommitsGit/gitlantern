import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useId, useState, type FormEvent } from 'react'
import { addRemoteAction, editRemoteActions, formatCommand } from '../../../shared/git-actions'
import type { Remote } from '../../../shared/repository-types'
import { useNameValidity } from '../use-name-validity'
import { DimWindowControls } from './DimWindowControls'

interface RemoteDialogProps {
    // The remote to edit, or null to add a new one.
    remote: Remote | null
    remotes: Remote[]
    onSubmit(remoteName: string, url: string): void
    onCancel(): void
}

// Adds a remote, or changes the name and URL of one, with the name checked as it's typed.
export function RemoteDialog({ remote, remotes, onSubmit, onCancel }: RemoteDialogProps): React.JSX.Element {
    const [name, setName] = useState(remote?.name ?? '')
    const [url, setUrl] = useState(remote?.url ?? '')
    const nameFieldId = useId()
    const urlFieldId = useId()
    const trimmedName = name.trim()
    const trimmedUrl = url.trim()
    const isNameValid = useNameValidity(trimmedName, window.api.isValidRemoteName)
    const isNameUnchanged = remote !== null && trimmedName === remote.name
    const isTaken = !isNameUnchanged && remotes.some((candidate) => candidate.name === trimmedName)
    const isUrlValid = trimmedUrl !== '' && !trimmedUrl.startsWith('-')
    const actions =
        remote === null
            ? [addRemoteAction(trimmedName || '<name>', trimmedUrl || '<url>')]
            : editRemoteActions(remote, trimmedName, trimmedUrl)
    const canSubmit =
        (isNameUnchanged || (isNameValid === true && !isTaken)) &&
        isUrlValid &&
        (remote === null || actions.length > 0)

    function submit(event: FormEvent): void {
        event.preventDefault()
        if (canSubmit) onSubmit(trimmedName, trimmedUrl)
    }

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <form className="flex flex-col gap-3.5" onSubmit={submit}>
                        <AlertDialog.Title className="text-title">
                            {remote === null ? 'Add remote' : `Edit remote ${remote.name}`}
                        </AlertDialog.Title>
                        <div className="flex flex-col gap-1">
                            <label className="text-label text-ink-2" htmlFor={nameFieldId}>
                                Name
                            </label>
                            <input
                                className="input font-mono"
                                id={nameFieldId}
                                value={name}
                                autoFocus
                                aria-invalid={isTaken || (!isNameUnchanged && isNameValid === false)}
                                aria-describedby={`${nameFieldId}-problem`}
                                onChange={(event) => setName(event.target.value)}
                            />
                            <span
                                id={`${nameFieldId}-problem`}
                                className="text-small text-danger"
                                aria-live="polite"
                            >
                                {isTaken
                                    ? `A remote named ${trimmedName} already exists`
                                    : !isNameUnchanged && isNameValid === false
                                      ? "Git doesn't allow this name"
                                      : ''}
                            </span>
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-label text-ink-2" htmlFor={urlFieldId}>
                                URL
                            </label>
                            <input
                                className="input font-mono"
                                id={urlFieldId}
                                value={url}
                                spellCheck={false}
                                onChange={(event) => setUrl(event.target.value)}
                            />
                        </div>
                        {actions.length > 0 && (
                            <span className="command-box whitespace-pre-wrap">
                                {actions.map((action) => formatCommand(action.typedArguments)).join('\n')}
                            </span>
                        )}
                        <div className="flex items-center justify-end gap-2">
                            <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                            <button className="button button-primary" type="submit" disabled={!canSubmit}>
                                {remote === null ? 'Add' : 'Save'}
                            </button>
                        </div>
                    </form>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
