import { isNoAnswer } from '../../../shared/typed-command/no-answer'
import type { TypedCommandState } from '../../../shared/typed-command/typed-command-state'
import type { CommandOutputSetting } from '../../../shared/settings'

export function hasFailed(state: TypedCommandState): boolean {
    const { isRunning, wasStopped, exitCode } = state
    return !isRunning && !wasStopped && exitCode !== 0 && !isNoAnswer(state)
}

interface EndSituation {
    showOutput: CommandOutputSetting
    isDialogOpen: boolean
    // Someone may be typing.
    isInTextField: boolean
}

/** What to do with a command that ends while Search commands is closed. */
export function endWhileClosed(
    state: TypedCommandState,
    { showOutput, isDialogOpen, isInTextField }: EndSituation
): 'forget' | 'open' | 'keep-banner' {
    if (!hasFailed(state)) return 'forget'
    return showOutput !== 'when-asked' && !isDialogOpen && !isInTextField ? 'open' : 'keep-banner'
}
