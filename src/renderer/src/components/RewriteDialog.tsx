import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type { CommitMessage } from '../../../shared/commit-message'
import { formatCommand } from '../../../shared/git-actions'
import { rewriteTypedArguments } from '../../../shared/rewrite-actions'
import type { NewHashes, RewriteDetails, RewriteRequest, RewriteResult } from '../../../shared/rewrite-types'
import { errorMessage } from '../error-message'
import { isPlainEnter, isSubmitShortcut } from '../submit-shortcut'
import { CommandButton } from './CommandButton'
import { DimWindowControls } from './DimWindowControls'
import { RewriteNotices } from './RewriteNotices'

/** What the dialogs that rewrite a commit have in common. */
export interface RewriteDialogProps {
    commitHash: string
    runCommand(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null>
    onRewritten(newHashes: NewHashes): void
    onCancel(): void
}

interface RewriteDialogContent<Details extends RewriteDetails> {
    // Must be the same function on every render.
    readDetails(commitHash: string): Promise<Details>
    rewrite(request: RewriteRequest): Promise<RewriteResult>
    title(details: Details | null): string
    // Shown under the title once the details are read.
    header?(details: Details): ReactNode
    // The warnings about what is on a remote and about what keeps the old commits, when they apply.
    pushedWarning(details: Details, remote: string): string
    keptText(keptBy: string[]): string
    // True when the offered message can be submitted as it is.
    canSubmitUnchanged: boolean
    submitLabel: string
    explanation: string
}

export function RewriteDialog<Details extends RewriteDetails>({
    commitHash,
    runCommand,
    onRewritten,
    onCancel,
    readDetails,
    rewrite,
    title,
    header,
    pushedWarning,
    keptText,
    canSubmitUnchanged,
    submitLabel,
    explanation
}: RewriteDialogProps & RewriteDialogContent<Details>): React.JSX.Element {
    // null until the commit has been read.
    const [details, setDetails] = useState<Details | null>(null)
    const [message, setMessage] = useState<CommitMessage>({ summary: '', description: '' })
    const [movesBranches, setMovesBranches] = useState(false)
    const [failure, setFailure] = useState<string | null>(null)
    const [isRunning, setIsRunning] = useState(false)
    const descriptionField = useRef<HTMLTextAreaElement>(null)

    useEffect(() => {
        let isCurrent = true
        readDetails(commitHash).then(
            (read) => {
                if (!isCurrent) return
                setDetails(read)
                setMessage(read.message)
                setMovesBranches(read.movesBranchesByDefault)
            },
            (error: unknown) => isCurrent && setFailure(errorMessage(error))
        )
        return () => {
            isCurrent = false
        }
    }, [commitHash, readDetails])

    const isUnchanged =
        message.summary === details?.message.summary && message.description === details.message.description
    const canSubmit =
        details !== null &&
        (canSubmitUnchanged || !isUnchanged) &&
        message.summary.trim() !== '' &&
        !isRunning
    const typedCommand = formatCommand(
        details === null
            ? ['rebase', '-i']
            : rewriteTypedArguments({
                  ...details,
                  movesOtherBranches: details.movableBranches.length === 0 ? null : movesBranches
              })
    )

    async function run(): Promise<void> {
        if (!canSubmit) return
        setIsRunning(true)
        setFailure(null)
        let result: RewriteResult | null = null
        await runCommand(async () => {
            try {
                result = await rewrite({
                    commitHash,
                    headHash: details.headHash,
                    message,
                    movesOtherBranches: movesBranches
                })
                return result.record
            } catch (error) {
                setFailure(errorMessage(error))
                return null
            }
        })
        setIsRunning(false)
        // TypeScript doesn't see the assignment in the callback.
        const finished = result as RewriteResult | null
        if (finished === null) return
        if (finished.newHashes === null) setFailure(finished.record.output || `${typedCommand} failed`)
        else onRewritten(finished.newHashes)
    }

    function submit(event: FormEvent): void {
        event.preventDefault()
        void run()
    }

    function submitOnShortcut(event: KeyboardEvent): void {
        if (!isSubmitShortcut(event)) return
        event.preventDefault()
        void run()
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
                        <AlertDialog.Title className="text-title">{title(details)}</AlertDialog.Title>
                        <div className="flex min-h-0 flex-col gap-3.5 overflow-auto p-0.5">
                            {details !== null && header?.(details)}
                            {details !== null && (
                                <RewriteNotices
                                    pushedWarning={
                                        details.pushedTo === null
                                            ? null
                                            : pushedWarning(details, details.pushedTo)
                                    }
                                    movableBranches={details.movableBranches}
                                    movesBranches={movesBranches}
                                    onMovesBranchesChange={setMovesBranches}
                                    keptText={details.keptBy.length === 0 ? null : keptText(details.keptBy)}
                                />
                            )}
                            <div className="flex flex-none flex-col gap-1">
                                <label className="text-label text-ink-2" htmlFor="rewrite-summary">
                                    Summary
                                </label>
                                <textarea
                                    className="input block field-sizing-content max-h-[calc(3lh+10px)] resize-none"
                                    id="rewrite-summary"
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
                                <label className="text-label text-ink-2" htmlFor="rewrite-description">
                                    Description
                                </label>
                                <textarea
                                    ref={descriptionField}
                                    className="input block field-sizing-content max-h-[calc(10lh+10px)] min-h-[calc(3lh+10px)] resize-none"
                                    id="rewrite-description"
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
                                preview={{ typedCommand, explanation }}
                                disabled={!canSubmit}
                            >
                                {submitLabel}
                            </CommandButton>
                        </div>
                    </form>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
