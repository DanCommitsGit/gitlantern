import { useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import { abortOperationAction } from '../../../shared/git-actions'
import type { Operation } from '../../../shared/repository-types'
import { abortRow } from '../command-search/operation-search-actions'
import { useSearchActions } from '../command-search/use-search-actions'
import { abortOperation } from '../operation-actions'
import { abortOperationPreview } from '../operation-previews'
import { useLockReason } from '../repository-lock'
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
    // Set to also list the button in Search commands, under this heading.
    searchHeading?: string
}

/** Aborts the stopped operation, asking first when that would lose something. */
export function AbortOperationButton({
    operation,
    label,
    blockedReason,
    disabled,
    onStep,
    runCommand,
    searchHeading
}: AbortOperationButtonProps): React.JSX.Element {
    const [isConfirming, setIsConfirming] = useState(false)

    function abort(): void {
        onStep()
        void abortOperation(runCommand)
    }

    function askOrAbort(): void {
        if (blockedReason !== null) return
        if (operation.changedSinceStopCount === 0 && !operation.hasEarlierWork) abort()
        else setIsConfirming(true)
    }

    const preview = abortOperationPreview(operation)
    const lockReason = useLockReason(preview.typedCommand)
    useSearchActions(
        searchHeading === undefined
            ? []
            : [
                  abortRow(
                      searchHeading,
                      operation,
                      {
                          isDisabled: disabled || blockedReason !== null || lockReason !== null,
                          note: lockReason ?? blockedReason
                      },
                      askOrAbort
                  )
              ]
    )

    return (
        <>
            <CommandButton
                // aria-disabled rather than disabled, so hover and focus still show the reason.
                aria-disabled={blockedReason !== null || undefined}
                note={blockedReason ?? undefined}
                className="button flex-none"
                disabled={disabled}
                preview={preview}
                onClick={askOrAbort}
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
