import { useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import { abortOperationAction } from '../../../shared/git-actions'
import type { Operation } from '../../../shared/repository-types'
import { previewAction } from '../command-preview'
import { abortOperation } from '../operation-actions'
import { abortLossText, keepGoingLabel } from '../operation-text'
import { CommandButton } from './CommandButton'
import { ConfirmOperationDialog } from './ConfirmOperationDialog'

interface AbortOperationButtonProps {
    operation: Operation
    label: string
    // Why it can't be used, or null.
    blockedReason: string | null
    disabled: boolean
    // Git is about to move on from this stop.
    onStep(): void
    runCommand(command: () => Promise<CommandRecord>): Promise<CommandRecord | null>
}

/** Aborts the stopped operation, asking first when that would lose something. */
export function AbortOperationButton({
    operation,
    label,
    blockedReason,
    disabled,
    onStep,
    runCommand
}: AbortOperationButtonProps): React.JSX.Element {
    const [isConfirming, setIsConfirming] = useState(false)

    function abort(): void {
        onStep()
        void abortOperation(runCommand)
    }

    return (
        <>
            <CommandButton
                // aria-disabled rather than disabled, so hover and focus still show the reason.
                aria-disabled={blockedReason !== null || undefined}
                note={blockedReason ?? undefined}
                className="button flex-none"
                disabled={disabled}
                preview={previewAction(
                    abortOperationAction(operation.kind),
                    `Stops the ${operation.kind} and puts everything back as it was before`
                )}
                onClick={() => {
                    if (blockedReason !== null) return
                    if (operation.changedSinceStopCount === 0 && !operation.hasEarlierWork) abort()
                    else setIsConfirming(true)
                }}
            >
                {label}
            </CommandButton>
            {isConfirming && (
                <ConfirmOperationDialog
                    title={`Abort the ${operation.kind}?`}
                    description={abortLossText(operation)}
                    action={abortOperationAction(operation.kind)}
                    keepLabel={keepGoingLabel(operation.kind)}
                    confirmLabel="Abort"
                    onKeepGoing={() => setIsConfirming(false)}
                    onConfirm={() => {
                        setIsConfirming(false)
                        abort()
                    }}
                />
            )}
        </>
    )
}
