import { commandProblem } from '../../../shared/rebase-command'
import { runAgainRow } from '../command-search/operation-search-actions'
import { useSearchActions } from '../command-search/use-search-actions'
import { RUN_AGAIN_BLOCKED_TEXT } from '../command-stop-text'
import { runAgainPreview } from '../operation-previews'
import { useLockReason } from '../repository-lock'
import type { OperationSteps } from '../use-operation-steps'
import { CommandButton } from './CommandButton'
import { RunningLabel } from './RunningLabel'

interface RunAgainButtonProps {
    command: string
    // git continues from the files as they are, so changes have to be committed or restored first.
    changedCount: number
    steps: OperationSteps
    // Why the rebase can't move on, or null.
    stepBlockedReason: string | null
    onRun(): void
    // Set to also list the button in Search commands, under this heading.
    searchHeading?: string
}

export function RunAgainButton({
    command,
    changedCount,
    steps,
    stepBlockedReason,
    onRun,
    searchHeading
}: RunAgainButtonProps): React.JSX.Element {
    const blockedReason = stepBlockedReason ?? (changedCount > 0 ? RUN_AGAIN_BLOCKED_TEXT : null)
    const isBlocked = blockedReason !== null || commandProblem(command) !== null
    const preview = runAgainPreview(command)
    const lockReason = useLockReason(preview.typedCommand)

    function runAgain(): void {
        if (isBlocked) return
        onRun()
        void steps.runCommandAgain(command)
    }

    useSearchActions(
        searchHeading === undefined
            ? []
            : [
                  runAgainRow(
                      searchHeading,
                      command,
                      {
                          isDisabled: isBlocked || steps.runningStep !== null || lockReason !== null,
                          note: lockReason ?? blockedReason
                      },
                      runAgain
                  )
              ]
    )

    return (
        <CommandButton
            className="button flex-none"
            aria-disabled={isBlocked || undefined}
            note={blockedReason ?? undefined}
            disabled={steps.runningStep !== null}
            preview={preview}
            onClick={runAgain}
        >
            {steps.runningStep === 'run-again' ? <RunningLabel label="Running…" /> : 'Run again'}
        </CommandButton>
    )
}
