import { useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import {
    abortOperationAction,
    continueOperationAction,
    skipOperationAction
} from '../../../shared/git-actions'
import type { RepositoryStatus } from '../../../shared/repository-types'
import { previewAction } from '../command-preview'
import { GLOSSARY } from '../glossary'
import { canContinue } from '../can-continue'
import { abortOperation } from '../operation-actions'
import {
    abortLossText,
    keepGoingLabel,
    operationBannerText,
    skipHoverText,
    skipLossText
} from '../operation-text'
import {
    EDIT_LIST_COMMAND,
    OPEN_REMAINING_EXPLANATION,
    REMAINING_COMMITS_LABEL
} from '../remaining-commits-text'
import type { CommitMessage } from '../use-amend'
import type { OperationSteps } from '../use-operation-steps'
import { CommandButton } from './CommandButton'
import { ConfirmOperationDialog } from './ConfirmOperationDialog'
import { Hint } from './Hint'
import { RunningLabel } from './RunningLabel'

interface OperationBannerProps {
    status: RepositoryStatus
    // The commit form's message, which Continue commits with.
    message: CommitMessage
    steps: OperationSteps
    // Why Abort, Skip commit and Continue can't be used, or null.
    stepBlockedReason: string | null
    // Git is about to move on from this stop.
    onStep(): void
    onShowRemaining(): void
    runCommand(command: () => Promise<CommandRecord>): Promise<CommandRecord | null>
}

/** Shows the merge, rebase, cherry-pick or revert git stopped in, or other conflicts. */
export function OperationBanner({
    status,
    message,
    steps,
    stepBlockedReason,
    onStep,
    onShowRemaining,
    runCommand
}: OperationBannerProps): React.JSX.Element | null {
    const [isConfirmingAbort, setIsConfirmingAbort] = useState(false)
    // The short hash of the commit the skip question is about, so the question closes when git moves on to another.
    const [confirmingSkipOf, setConfirmingSkipOf] = useState<string | null>(null)
    const conflictCount = status.unstaged.filter((change) => change.status === 'U').length
    const { operation } = status
    const text = operationBannerText(operation, conflictCount)
    if (text === null) return null
    const skippedHash = operation?.canSkip ? operation.stoppedAt?.shortHash : undefined
    const isRunning = steps.runningStep !== null
    const isBlocked = stepBlockedReason !== null
    const blockedProps = {
        // aria-disabled rather than disabled, so hover and focus still show the reason.
        'aria-disabled': isBlocked || undefined,
        note: stepBlockedReason ?? undefined
    }

    function skip(): void {
        onStep()
        void steps.skipOperation()
    }

    function abort(): void {
        onStep()
        void abortOperation(runCommand)
    }

    return (
        <div className="banner banner-warning flex flex-none items-center gap-3 rounded-none">
            <span className="min-w-0 flex-1">
                <span className="font-semibold">
                    {operation?.inPlace === undefined ? (
                        text.title
                    ) : (
                        <Hint entry={GLOSSARY.interactiveRebase}>{text.title}</Hint>
                    )}
                </span>
                {text.details.map((detail) => ` · ${detail}`)}
            </span>
            {operation && (
                <>
                    {operation.kind === 'rebase' && operation.hasRemainingCommits && (
                        <CommandButton
                            className="button flex-none"
                            disabled={isRunning}
                            preview={{
                                typedCommand: EDIT_LIST_COMMAND,
                                explanation: OPEN_REMAINING_EXPLANATION
                            }}
                            onClick={onShowRemaining}
                        >
                            {REMAINING_COMMITS_LABEL}
                        </CommandButton>
                    )}
                    <CommandButton
                        {...blockedProps}
                        className="button flex-none"
                        disabled={isRunning}
                        preview={previewAction(
                            abortOperationAction(operation.kind),
                            `Stops the ${operation.kind} and puts everything back as it was before`
                        )}
                        onClick={() => {
                            if (isBlocked) return
                            const losesNothing =
                                operation.changedSinceStopCount === 0 && !operation.hasEarlierWork
                            if (losesNothing) abort()
                            else setIsConfirmingAbort(true)
                        }}
                    >
                        Abort
                    </CommandButton>
                    {skippedHash !== undefined && (
                        <CommandButton
                            {...blockedProps}
                            className="button flex-none disabled:data-running:cursor-progress disabled:data-running:opacity-100"
                            data-running={steps.runningStep === 'skip' || undefined}
                            disabled={isRunning}
                            preview={previewAction(
                                skipOperationAction(),
                                skipHoverText(skippedHash, operation.mergedName)
                            )}
                            onClick={() => {
                                if (isBlocked) return
                                if (operation.changedSinceStopCount !== 0) setConfirmingSkipOf(skippedHash)
                                else skip()
                            }}
                        >
                            {steps.runningStep === 'skip' ? (
                                <RunningLabel label="Skipping…" />
                            ) : (
                                'Skip commit'
                            )}
                        </CommandButton>
                    )}
                    <CommandButton
                        {...blockedProps}
                        className="button flex-none disabled:data-running:cursor-progress disabled:data-running:opacity-100"
                        data-running={steps.runningStep === 'continue' || undefined}
                        // A disabled button shows no hover note.
                        disabled={!isBlocked && (isRunning || !canContinue(status, message))}
                        preview={previewAction(
                            continueOperationAction(operation.kind),
                            operation.pause === undefined
                                ? `Commits with the message in the commit form and continues the ${operation.kind}`
                                : `Continues the ${operation.kind}`
                        )}
                        onClick={() => {
                            if (isBlocked) return
                            onStep()
                            void steps.continueOperation(message)
                        }}
                    >
                        {steps.runningStep === 'continue' ? <RunningLabel label="Continuing…" /> : 'Continue'}
                    </CommandButton>
                </>
            )}
            {operation && isConfirmingAbort && (
                <ConfirmOperationDialog
                    title={`Abort the ${operation.kind}?`}
                    description={abortLossText(operation)}
                    action={abortOperationAction(operation.kind)}
                    keepLabel={keepGoingLabel(operation.kind)}
                    confirmLabel="Abort"
                    onKeepGoing={() => setIsConfirmingAbort(false)}
                    onConfirm={() => {
                        setIsConfirmingAbort(false)
                        abort()
                    }}
                />
            )}
            {operation && skippedHash !== undefined && confirmingSkipOf === skippedHash && (
                <ConfirmOperationDialog
                    title={`Skip ${skippedHash}?`}
                    description={skipLossText(operation.changedSinceStopCount)}
                    action={skipOperationAction()}
                    keepLabel={keepGoingLabel(operation.kind)}
                    confirmLabel="Skip commit"
                    onKeepGoing={() => setConfirmingSkipOf(null)}
                    onConfirm={() => {
                        setConfirmingSkipOf(null)
                        skip()
                    }}
                />
            )}
        </div>
    )
}
