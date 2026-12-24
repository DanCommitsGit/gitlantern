import { useEffect, useState, type FormEvent } from 'react'
import { oneLineSummary } from '../../../shared/commit-message'
import { formatCommand } from '../../../shared/git-actions'
import { rewriteTypedArguments } from '../../../shared/rewrite-actions'
import type { DropPreview, DropResult, RewriteDetails } from '../../../shared/rewrite-types'
import { shortHashOf } from '../../../shared/short-hash'
import { errorMessage } from '../error-message'
import { DROP_EXPLANATION, keptByText } from '../rewrite-text'
import { useRewriteDialog } from '../use-rewrite-dialog'
import { CommandButton } from './CommandButton'
import { ConflictWarning } from './ConflictWarning'
import type { RewriteDialogProps } from './RewriteDialog'
import { RewriteDialogFrame } from './RewriteDialogFrame'
import { RewriteNotices } from './RewriteNotices'

interface DropDialogProps extends RewriteDialogProps {
    // Called when git stopped partway through the drop.
    onStopped(commitHash: string, result: DropResult): void
    onStashConflict(): void
}

export function DropDialog({
    commitHash,
    runCommand,
    onRewritten,
    onCancel,
    onStopped,
    onStashConflict
}: DropDialogProps): React.JSX.Element {
    const { details, movesBranches, setMovesBranches, failure, setFailure, isRunning, run } =
        useRewriteDialog<RewriteDetails>(commitHash, window.api.readDropDetails, runCommand)
    // null until git has worked out what the drop would run into.
    const [preview, setPreview] = useState<DropPreview | null>(null)
    const shortHash = shortHashOf(commitHash)

    useEffect(() => {
        let isCurrent = true
        window.api.readDropPreview(commitHash).then(
            (read) => isCurrent && setPreview(read),
            (error: unknown) => isCurrent && setFailure(errorMessage(error))
        )
        return () => {
            isCurrent = false
        }
    }, [commitHash, setFailure])

    const canDrop = details !== null && preview !== null && !isRunning
    const typedCommand = formatCommand(
        details === null
            ? ['rebase', '-i']
            : rewriteTypedArguments({
                  ...details,
                  movesOtherBranches: details.movableBranches.length === 0 ? null : movesBranches
              })
    )

    async function drop(event: FormEvent): Promise<void> {
        event.preventDefault()
        if (!canDrop) return
        const result = await run(() =>
            window.api.dropCommit({
                commitHash,
                headHash: details.headHash,
                movesOtherBranches: movesBranches
            })
        )
        if (result === null) return
        if (result.hasStashConflict) onStashConflict()
        if (result.isStopped) onStopped(commitHash, result)
        else if (result.record.exitCode === 0) onRewritten(result.newHashes ?? {})
        else setFailure(result.record.output || `${typedCommand} failed`)
    }

    return (
        <RewriteDialogFrame
            title={`Drop ${shortHash}?`}
            failure={failure}
            isRunning={isRunning}
            onCancel={onCancel}
            focusesCancel
            onSubmit={(event) => void drop(event)}
            submitButton={
                <CommandButton
                    className="button button-danger"
                    type="submit"
                    preview={{ typedCommand, explanation: DROP_EXPLANATION }}
                    disabled={!canDrop}
                >
                    Drop
                </CommandButton>
            }
        >
            {details !== null && (
                <p className="flex-none wrap-anywhere">{oneLineSummary(details.message.summary)}</p>
            )}
            <p className="flex-none text-ink-2">
                This commit&apos;s changes will be taken out of your files.
            </p>
            {details !== null && (
                <RewriteNotices
                    pushedWarning={
                        details.pushedTo === null
                            ? null
                            : `${shortHash} is already on ${details.pushedTo}. Dropping it will mean a force push.`
                    }
                    movableBranches={details.movableBranches}
                    movesBranches={movesBranches}
                    onMovesBranchesChange={setMovesBranches}
                    keptText={details.keptBy.length === 0 ? null : keptByText(details.keptBy, 'commit')}
                >
                    {preview !== null && preview.expectedConflicts.length > 0 && (
                        <ConflictWarning heading="Expected conflicts" paths={preview.expectedConflicts} />
                    )}
                    {preview?.willStash && (
                        <p className="flex-none text-ink-2">
                            Your uncommitted changes will be stashed, then put back.
                        </p>
                    )}
                </RewriteNotices>
            )}
            <span className="command-box flex-none whitespace-pre-wrap">{typedCommand}</span>
        </RewriteDialogFrame>
    )
}
