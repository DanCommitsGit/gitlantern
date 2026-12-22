import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type { CommitMessage } from '../../../shared/commit-message'
import { formatCommand } from '../../../shared/git-actions'
import { rewordTypedArguments } from '../../../shared/rewrite-actions'
import type { NewHashes, RewriteDetails, RewordResult } from '../../../shared/rewrite-types'
import { shortHashOf } from '../../../shared/short-hash'
import { errorMessage } from '../error-message'
import { keptByText, REWORD_EXPLANATION } from '../rewrite-text'
import { isPlainEnter, isSubmitShortcut } from '../submit-shortcut'
import { CommandButton } from './CommandButton'
import { DimWindowControls } from './DimWindowControls'

interface RewordDialogProps {
    commitHash: string
    runCommand(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null>
    onReworded(newHashes: NewHashes): void
    onCancel(): void
}

export function RewordDialog({
    commitHash,
    runCommand,
    onReworded,
    onCancel
}: RewordDialogProps): React.JSX.Element {
    // null until the commit has been read.
    const [details, setDetails] = useState<RewriteDetails | null>(null)
    const [message, setMessage] = useState<CommitMessage>({ summary: '', description: '' })
    const [failure, setFailure] = useState<string | null>(null)
    const [isRunning, setIsRunning] = useState(false)
    const descriptionField = useRef<HTMLTextAreaElement>(null)
    const shortHash = shortHashOf(commitHash)

    useEffect(() => {
        let isCurrent = true
        window.api.readRewriteDetails(commitHash).then(
            (readDetails) => {
                if (!isCurrent) return
                setDetails(readDetails)
                setMessage(readDetails.message)
            },
            (error: unknown) => isCurrent && setFailure(errorMessage(error))
        )
        return () => {
            isCurrent = false
        }
    }, [commitHash])

    const isUnchanged =
        message.summary === details?.message.summary && message.description === details.message.description
    const canReword = details !== null && !isUnchanged && message.summary.trim() !== '' && !isRunning
    const typedCommand = formatCommand(details === null ? ['rebase', '-i'] : rewordTypedArguments(details))

    async function reword(): Promise<void> {
        if (!canReword) return
        setIsRunning(true)
        setFailure(null)
        let result: RewordResult | null = null
        await runCommand(async () => {
            try {
                result = await window.api.rewordCommit({ commitHash, headHash: details.headHash, message })
                return result.record
            } catch (error) {
                setFailure(errorMessage(error))
                return null
            }
        })
        setIsRunning(false)
        // TypeScript doesn't see the assignment in the callback.
        const finished = result as RewordResult | null
        if (finished === null) return
        if (finished.newHashes === null) setFailure(finished.record.output || `${typedCommand} failed`)
        else onReworded(finished.newHashes)
    }

    function submit(event: FormEvent): void {
        event.preventDefault()
        void reword()
    }

    function submitOnShortcut(event: KeyboardEvent): void {
        if (!isSubmitShortcut(event)) return
        event.preventDefault()
        void reword()
    }

    function moveToDescriptionOnEnter(event: KeyboardEvent): void {
        if (!isPlainEnter(event)) return
        event.preventDefault()
        descriptionField.current?.focus()
    }

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && !isRunning && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <form
                        className="flex min-h-0 flex-col gap-3.5"
                        onSubmit={submit}
                        onKeyDown={submitOnShortcut}
                    >
                        <AlertDialog.Title className="text-title">Reword {shortHash}</AlertDialog.Title>
                        <div className="flex min-h-0 flex-col gap-3.5 overflow-auto p-0.5">
                            {details !== null && details.pushedTo !== null && (
                                <div className="banner banner-warning flex-none">
                                    {shortHash} is already on {details.pushedTo}. Rewording it will mean a
                                    force push.
                                </div>
                            )}
                            {details !== null && details.keptBy.length > 0 && (
                                <p className="flex-none text-small wrap-anywhere text-ink-2">
                                    {keptByText(details.keptBy)}
                                </p>
                            )}
                            <div className="flex flex-none flex-col gap-1">
                                <label className="text-label text-ink-2" htmlFor="reword-summary">
                                    Summary
                                </label>
                                <textarea
                                    className="input block field-sizing-content max-h-[calc(3lh+10px)] resize-none"
                                    id="reword-summary"
                                    rows={1}
                                    disabled={details === null}
                                    value={message.summary}
                                    onChange={(event) =>
                                        setMessage({ ...message, summary: event.target.value })
                                    }
                                    onKeyDown={moveToDescriptionOnEnter}
                                />
                            </div>
                            <div className="flex flex-none flex-col gap-1">
                                <label className="text-label text-ink-2" htmlFor="reword-description">
                                    Description
                                </label>
                                <textarea
                                    ref={descriptionField}
                                    className="input block field-sizing-content max-h-[calc(10lh+10px)] min-h-[calc(3lh+10px)] resize-none"
                                    id="reword-description"
                                    disabled={details === null}
                                    value={message.description}
                                    onChange={(event) =>
                                        setMessage({ ...message, description: event.target.value })
                                    }
                                />
                            </div>
                            <span className="command-box flex-none whitespace-pre-wrap">{typedCommand}</span>
                        </div>
                        {failure !== null && (
                            <div
                                className="banner banner-danger max-h-32 flex-none overflow-auto"
                                role="alert"
                            >
                                {failure}
                            </div>
                        )}
                        <div className="flex flex-none items-center justify-end gap-2">
                            <AlertDialog.Close className="button" disabled={isRunning}>
                                Cancel
                            </AlertDialog.Close>
                            <CommandButton
                                className="button button-primary"
                                type="submit"
                                preview={{ typedCommand, explanation: REWORD_EXPLANATION }}
                                disabled={!canReword}
                            >
                                Reword
                            </CommandButton>
                        </div>
                    </form>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
