import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useEffect, useState, type FormEvent } from 'react'
import { createTagAction, formatCommand, type TagRequest } from '../../../shared/git-actions'
import type { Identity } from '../../../shared/gitlantern-api'
import type { Tag } from '../../../shared/repository-types'
import { shortHashOf } from '../../../shared/short-hash'
import { DimWindowControls } from './DimWindowControls'

const NAME_CHECK_DELAY_MILLISECONDS = 150

interface CreateTagDialogProps {
    commitHash: string
    tags: Tag[]
    identity: Identity
    onCreate(request: TagRequest): void
    onCancel(): void
}

export function CreateTagDialog({
    commitHash,
    tags,
    identity,
    onCreate,
    onCancel
}: CreateTagDialogProps): React.JSX.Element {
    const [name, setName] = useState('')
    const [isAnnotated, setIsAnnotated] = useState(true)
    const [message, setMessage] = useState('')
    // Git's verdict on the last name checked; null until the first check finishes.
    const [checkedName, setCheckedName] = useState<{ name: string; isValid: boolean } | null>(null)

    const trimmedName = name.trim()
    const trimmedMessage = message.trim()
    const isTaken = tags.some((tag) => tag.name === trimmedName)
    const isInvalid = checkedName?.name === trimmedName && !checkedName.isValid
    const hasIdentity = identity.name !== null && identity.email !== null
    const request: TagRequest = {
        name: trimmedName,
        commitHash,
        message: isAnnotated ? trimmedMessage : null
    }
    const canCreate =
        trimmedName !== '' &&
        checkedName?.name === trimmedName &&
        checkedName.isValid &&
        !isTaken &&
        (!isAnnotated || (trimmedMessage !== '' && hasIdentity))

    useEffect(() => {
        if (trimmedName === '') return
        let isCurrent = true
        const timer = setTimeout(() => {
            window.api.isValidTagName(trimmedName).then(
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
                            Create tag on {shortHashOf(commitHash)}
                        </AlertDialog.Title>
                        <div className="flex flex-col gap-1">
                            <label className="text-label text-ink-2" htmlFor="tag-name">
                                Name
                            </label>
                            <input
                                className="input font-mono"
                                id="tag-name"
                                value={name}
                                autoFocus
                                aria-invalid={isTaken || isInvalid}
                                aria-describedby="tag-name-problem"
                                onChange={(event) => setName(event.target.value)}
                            />
                            <span id="tag-name-problem" className="text-small text-danger" aria-live="polite">
                                {isTaken
                                    ? `A tag named ${trimmedName} already exists`
                                    : isInvalid
                                      ? "Git doesn't allow this name"
                                      : ''}
                            </span>
                        </div>
                        <label className="flex items-center gap-2 text-ink-2">
                            <input
                                type="checkbox"
                                checked={isAnnotated}
                                onChange={(event) => setIsAnnotated(event.target.checked)}
                            />
                            Annotated
                        </label>
                        {isAnnotated && (
                            <div className="flex flex-col gap-1">
                                <label className="text-label text-ink-2" htmlFor="tag-message">
                                    Message
                                </label>
                                <textarea
                                    className="input block resize-none"
                                    id="tag-message"
                                    rows={3}
                                    value={message}
                                    onChange={(event) => setMessage(event.target.value)}
                                />
                                {!hasIdentity && (
                                    <span className="text-small text-danger">
                                        Set your name and email in Changes to make an annotated tag.
                                    </span>
                                )}
                            </div>
                        )}
                        <span className="command-box">
                            {trimmedName === ''
                                ? 'git tag'
                                : formatCommand(createTagAction(request).typedArguments)}
                        </span>
                        <div className="flex items-center justify-end gap-2">
                            <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                            <button className="button button-primary" type="submit" disabled={!canCreate}>
                                Create tag
                            </button>
                        </div>
                    </form>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
