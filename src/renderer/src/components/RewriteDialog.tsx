import { useCallback, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type { CommitMessage } from '../../../shared/commit-message'
import { formatCommand } from '../../../shared/git-actions'
import { rewriteTypedArguments } from '../../../shared/rewrite-actions'
import type { NewHashes, RewriteDetails, RewriteRequest, RewriteResult } from '../../../shared/rewrite-types'
import { isPlainEnter, isSubmitShortcut } from '../submit-shortcut'
import { useRewriteDialog } from '../use-rewrite-dialog'
import { CommandButton } from './CommandButton'
import { RewriteDialogFrame } from './RewriteDialogFrame'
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
    const [message, setMessage] = useState<CommitMessage>({ summary: '', description: '' })
    const descriptionField = useRef<HTMLTextAreaElement>(null)
    const offerMessage = useCallback((read: Details) => setMessage(read.message), [])
    const { details, movesBranches, setMovesBranches, failure, setFailure, isRunning, run } =
        useRewriteDialog(commitHash, readDetails, runCommand, offerMessage)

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

    async function rewriteAndReport(): Promise<void> {
        if (!canSubmit) return
        const result = await run(() =>
            rewrite({ commitHash, headHash: details.headHash, message, movesOtherBranches: movesBranches })
        )
        if (result === null) return
        if (result.newHashes === null) setFailure(result.record.output || `${typedCommand} failed`)
        else onRewritten(result.newHashes)
    }

    function submit(event: FormEvent): void {
        event.preventDefault()
        void rewriteAndReport()
    }

    function submitOnShortcut(event: KeyboardEvent): void {
        if (!isSubmitShortcut(event)) return
        event.preventDefault()
        void rewriteAndReport()
    }

    function moveToDescriptionOnEnter(event: KeyboardEvent): void {
        if (!isPlainEnter(event)) return
        event.preventDefault()
        descriptionField.current?.focus()
    }

    return (
        <RewriteDialogFrame
            title={title(details)}
            failure={failure}
            isRunning={isRunning}
            onCancel={onCancel}
            onSubmit={submit}
            onKeyDown={submitOnShortcut}
            submitButton={
                <CommandButton
                    className="button button-primary"
                    type="submit"
                    preview={{ typedCommand, explanation }}
                    disabled={!canSubmit}
                >
                    {submitLabel}
                </CommandButton>
            }
        >
            {details !== null && header?.(details)}
            {details !== null && (
                <RewriteNotices
                    pushedWarning={
                        details.pushedTo === null ? null : pushedWarning(details, details.pushedTo)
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
                    onChange={(event) => setMessage({ ...message, summary: event.target.value })}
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
                    onChange={(event) => setMessage({ ...message, description: event.target.value })}
                />
            </div>
            <span className="command-box flex-none whitespace-pre-wrap">{typedCommand}</span>
        </RewriteDialogFrame>
    )
}
