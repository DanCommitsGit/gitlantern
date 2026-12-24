import { useContext, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import { skipOperationAction } from '../../../shared/git-actions'
import type { RepositoryStatus } from '../../../shared/repository-types'
import {
    continueRow,
    remainingCommitsRow,
    showOutputRow,
    skipRow
} from '../command-search/operation-search-actions'
import { useSearchActions } from '../command-search/use-search-actions'
import { GLOSSARY } from '../glossary'
import { canContinue } from '../can-continue'
import { countTrackedChanges } from '../changed-files'
import { keepGoingLabel, operationBannerText, skipText, skipLossText } from '../operation-text'
import { continuePreview, REMAINING_COMMITS_PREVIEW, skipPreview } from '../operation-previews'
import { REMAINING_COMMITS_LABEL } from '../remaining-commits-text'
import { RepositoryLockContext } from '../repository-lock'
import type { CommitMessage } from '../use-amend'
import type { OperationSteps } from '../use-operation-steps'
import type { SearchAction } from '../command-search/search-action'
import { AbortOperationButton } from './AbortOperationButton'
import { CommandButton } from './CommandButton'
import { ConfirmOperationDialog } from './ConfirmOperationDialog'
import { Hint } from './Hint'
import { RunAgainButton } from './RunAgainButton'
import { RunningLabel } from './RunningLabel'
import { ShowOutputButton } from './ShowOutputButton'
import { StopCommandButton } from './StopCommandButton'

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
    onShowOutput(): void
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
    onShowOutput,
    runCommand
}: OperationBannerProps): React.JSX.Element | null {
    // The short hash of the commit the skip question is about, so the question closes when git moves on to another.
    const [confirmingSkipOf, setConfirmingSkipOf] = useState<string | null>(null)
    const conflictCount = status.unstaged.filter((change) => change.status === 'U').length
    const { operation } = status
    const changedCount = countTrackedChanges(status)
    const text = operationBannerText(operation, conflictCount, changedCount)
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

    const commandPause = operation?.pause?.why === 'command' ? operation.pause : null
    const isContinueDisabled =
        !isBlocked && (isRunning || operation === null || !canContinue(status, message))

    function askOrSkip(): void {
        if (isBlocked || operation === null || skippedHash === undefined) return
        if (operation.changedSinceStopCount !== 0) setConfirmingSkipOf(skippedHash)
        else skip()
    }

    function continueStopped(): void {
        if (isBlocked) return
        onStep()
        void steps.continueOperation(message)
    }

    const lockReason = useContext(RepositoryLockContext)

    function searchRows(): SearchAction[] {
        if (text === null || !operation) return []
        const heading = text.title
        const hasShowOutput =
            operation.running !== undefined || (commandPause !== null && commandPause.outcome !== 'unknown')
        const showOutput = hasShowOutput ? [showOutputRow(heading, onShowOutput)] : []
        if (operation.running !== undefined) return showOutput
        const stepState = {
            isDisabled: isBlocked || isRunning || lockReason !== null,
            note: lockReason ?? stepBlockedReason
        }
        return [
            ...showOutput,
            ...(operation.kind === 'rebase' && operation.hasRemainingCommits
                ? [remainingCommitsRow(heading, isRunning || lockReason !== null, onShowRemaining)]
                : []),
            ...(skippedHash === undefined
                ? []
                : [skipRow(heading, skippedHash, operation, stepState, askOrSkip)]),
            ...(commandPause?.isRescheduled
                ? []
                : [
                      continueRow(
                          heading,
                          operation,
                          {
                              isDisabled: isBlocked || isContinueDisabled || lockReason !== null,
                              note: stepState.note
                          },
                          continueStopped
                      )
                  ])
        ]
    }
    useSearchActions(searchRows())
    if (text === null) return null

    if (operation?.running !== undefined) {
        return (
            <div className="banner banner-warning flex flex-none items-center gap-3 rounded-none">
                <span className="min-w-0 flex-1">
                    <span className="font-semibold">{text.title}</span>
                    {text.details.map((detail) => ` · ${detail}`)}
                </span>
                <ShowOutputButton onClick={onShowOutput} />
                <StopCommandButton searchHeading={text.title} />
            </div>
        )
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
                            preview={REMAINING_COMMITS_PREVIEW}
                            onClick={onShowRemaining}
                        >
                            {REMAINING_COMMITS_LABEL}
                        </CommandButton>
                    )}
                    <AbortOperationButton
                        operation={operation}
                        label="Abort"
                        blockedReason={stepBlockedReason}
                        disabled={isRunning}
                        onStep={onStep}
                        runCommand={runCommand}
                        searchHeading={text.title}
                    />
                    {commandPause && (
                        <>
                            {commandPause.outcome !== 'unknown' && (
                                <ShowOutputButton onClick={onShowOutput} />
                            )}
                            {(commandPause.isRescheduled || commandPause.outcome !== 'left-changes') && (
                                <RunAgainButton
                                    command={commandPause.command}
                                    changedCount={changedCount}
                                    steps={steps}
                                    stepBlockedReason={stepBlockedReason}
                                    onRun={onStep}
                                    searchHeading={text.title}
                                />
                            )}
                        </>
                    )}
                    {skippedHash !== undefined && (
                        <CommandButton
                            {...blockedProps}
                            className="button flex-none disabled:data-running:cursor-progress disabled:data-running:opacity-100"
                            data-running={steps.runningStep === 'skip' || undefined}
                            disabled={isRunning}
                            preview={skipPreview(skippedHash, operation)}
                            onClick={askOrSkip}
                        >
                            {steps.runningStep === 'skip' ? (
                                <RunningLabel label="Skipping…" />
                            ) : (
                                skipText(skippedHash, operation).label
                            )}
                        </CommandButton>
                    )}
                    {!commandPause?.isRescheduled && (
                        <CommandButton
                            {...blockedProps}
                            className="button flex-none disabled:data-running:cursor-progress disabled:data-running:opacity-100"
                            data-running={steps.runningStep === 'continue' || undefined}
                            // A disabled button shows no hover note.
                            disabled={isContinueDisabled}
                            preview={continuePreview(operation)}
                            onClick={continueStopped}
                        >
                            {steps.runningStep === 'continue' ? (
                                <RunningLabel label="Continuing…" />
                            ) : (
                                'Continue'
                            )}
                        </CommandButton>
                    )}
                </>
            )}
            {operation && skippedHash !== undefined && confirmingSkipOf === skippedHash && (
                <ConfirmOperationDialog
                    title={skipText(skippedHash, operation).question}
                    description={skipLossText(operation.changedSinceStopCount)}
                    action={skipOperationAction()}
                    keepLabel={keepGoingLabel(operation.kind)}
                    confirmLabel={skipText(skippedHash, operation).label}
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
