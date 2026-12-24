import { commandProblem } from '../../../shared/rebase-command'
import { RUN_AGAIN_BLOCKED_TEXT, shortCommand } from '../command-stop-text'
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
}

export function RunAgainButton({
    command,
    changedCount,
    steps,
    stepBlockedReason,
    onRun
}: RunAgainButtonProps): React.JSX.Element {
    const blockedReason = stepBlockedReason ?? (changedCount > 0 ? RUN_AGAIN_BLOCKED_TEXT : null)
    const isBlocked = blockedReason !== null || commandProblem(command) !== null
    return (
        <CommandButton
            className="button flex-none"
            aria-disabled={isBlocked || undefined}
            note={blockedReason ?? undefined}
            disabled={steps.runningStep !== null}
            preview={{
                typedCommand: 'git rebase --continue',
                explanation: `Runs ${shortCommand(command)} again, then continues the rebase`
            }}
            onClick={() => {
                if (isBlocked) return
                onRun()
                void steps.runCommandAgain(command)
            }}
        >
            {steps.runningStep === 'run-again' ? <RunningLabel label="Running…" /> : 'Run again'}
        </CommandButton>
    )
}
