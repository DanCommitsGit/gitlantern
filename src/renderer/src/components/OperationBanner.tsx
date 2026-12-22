import { useRef, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import {
    abortOperationAction,
    continueOperationAction,
    skipOperationAction
} from '../../../shared/git-actions'
import type { RepositoryStatus } from '../../../shared/repository-types'
import { previewAction } from '../command-preview'
import { GLOSSARY } from '../glossary'
import { abortOperation, continueOperation, skipOperation } from '../operation-actions'
import {
    abortLossText,
    keepGoingLabel,
    operationBannerText,
    skipHoverText,
    skipLossText
} from '../operation-text'
import type { CommitMessage } from '../use-amend'
import { CommandButton } from './CommandButton'
import { ConfirmOperationDialog } from './ConfirmOperationDialog'
import { Hint } from './Hint'

interface OperationBannerProps {
    status: RepositoryStatus
    // The commit form's message, which Continue commits with.
    message: CommitMessage
    runCommand(command: () => Promise<CommandRecord>): Promise<CommandRecord | null>
}

/** Shows the merge, rebase, cherry-pick or revert git stopped in, or other conflicts. */
export function OperationBanner({
    status,
    message,
    runCommand
}: OperationBannerProps): React.JSX.Element | null {
    const [isConfirmingAbort, setIsConfirmingAbort] = useState(false)
    // The short hash of the commit the skip question is about, so the question closes when git moves on to another.
    const [confirmingSkipOf, setConfirmingSkipOf] = useState<string | null>(null)
    const isSkipping = useRef(false)
    const conflictCount = status.unstaged.filter((change) => change.status === 'U').length
    const { operation } = status
    const text = operationBannerText(operation, conflictCount)
    if (text === null) return null
    const skippedHash = operation?.canSkip ? operation.stoppedAt?.shortHash : undefined

    // A second click while git runs would also skip the commit git stops at next.
    async function skip(): Promise<void> {
        if (isSkipping.current) return
        isSkipping.current = true
        await skipOperation(runCommand)
        isSkipping.current = false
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
                    <CommandButton
                        className="button"
                        preview={previewAction(
                            abortOperationAction(operation.kind),
                            `Stops the ${operation.kind} and puts everything back as it was before`
                        )}
                        onClick={() => {
                            if (operation.changedSinceStopCount === 0) void abortOperation(runCommand)
                            else setIsConfirmingAbort(true)
                        }}
                    >
                        Abort
                    </CommandButton>
                    {skippedHash !== undefined && (
                        <CommandButton
                            className="button"
                            preview={previewAction(
                                skipOperationAction(),
                                skipHoverText(skippedHash, operation.mergedName)
                            )}
                            onClick={() => {
                                if (operation.changedSinceStopCount === 0) void skip()
                                else setConfirmingSkipOf(skippedHash)
                            }}
                        >
                            Skip commit
                        </CommandButton>
                    )}
                    <CommandButton
                        className="button"
                        disabled={conflictCount > 0 || message.summary.trim() === ''}
                        preview={previewAction(
                            continueOperationAction(operation.kind),
                            `Commits with the message in the commit form and continues the ${operation.kind}`
                        )}
                        onClick={() => void continueOperation(runCommand, message)}
                    >
                        Continue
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
                        void abortOperation(runCommand)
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
                        void skip()
                    }}
                />
            )}
        </div>
    )
}
