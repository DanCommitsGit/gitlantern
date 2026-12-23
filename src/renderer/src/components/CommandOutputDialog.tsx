import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useLayoutEffect, useRef, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type { Operation } from '../../../shared/repository-types'
import { commandStopTitle, runningCommandText } from '../command-stop-text'
import { useCommandOutput } from '../use-command-output'
import type { OperationSteps } from '../use-operation-steps'
import { AbortOperationButton } from './AbortOperationButton'
import { CommandField } from './CommandField'
import { DimWindowControls } from './DimWindowControls'
import { RunAgainButton } from './RunAgainButton'
import { StopCommandButton } from './StopCommandButton'

interface CommandOutputDialogProps {
    // Running a command, or stopped at one.
    operation: Operation
    changedCount: number
    refreshCount: number
    steps: OperationSteps
    stepBlockedReason: string | null
    // Git is about to move on from this stop.
    onStep(): void
    runCommand(command: () => Promise<CommandRecord>): Promise<CommandRecord | null>
    onClose(): void
    onGoToChanges(): void
}

// How close to the end of the output, in pixels, still counts as reading the end.
const END_MARGIN = 4

/** The output of the command a rebase is running or stopped at. */
export function CommandOutputDialog({
    operation,
    changedCount,
    refreshCount,
    steps,
    stepBlockedReason,
    onStep,
    runCommand,
    onClose,
    onGoToChanges
}: CommandOutputDialogProps): React.JSX.Element {
    const { running } = operation
    const isRunning = running !== undefined
    const pause = operation.pause?.why === 'command' ? operation.pause : null
    const output = useCommandOutput(refreshCount, isRunning)
    const [typed, setTyped] = useState<string | null>(null)
    const command = running?.command?.command ?? typed ?? pause?.command ?? output?.command ?? ''

    const outputRef = useRef<HTMLDivElement>(null)
    // New output scrolls into view unless someone has scrolled up to read.
    const isAtEnd = useRef(true)
    useLayoutEffect(() => {
        const element = outputRef.current
        if (element !== null && isAtEnd.current) element.scrollTop = element.scrollHeight
    }, [output?.output])

    let title = ''
    if (running !== undefined) title = runningCommandText(running.command, false)
    else if (pause !== null) title = commandStopTitle(pause, changedCount)

    // Blank until the first read answers.
    let outputText = ''
    if (output !== undefined) {
        if (output?.output) outputText = output.output
        else if (isRunning) outputText = 'No output yet'
        else outputText = output === null ? 'No output was saved' : 'The command printed nothing'
    }

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onClose()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog w-[min(760px,calc(100vw-48px))]">
                    <AlertDialog.Title className="text-title wrap-anywhere">{title}</AlertDialog.Title>
                    <CommandField label="Command" value={command} disabled={isRunning} onChange={setTyped} />
                    <div
                        ref={outputRef}
                        className="output max-h-[45vh] min-h-32 flex-none overflow-auto"
                        tabIndex={0}
                        aria-label="Output"
                        role="log"
                        onScroll={(event) => {
                            const { scrollTop, scrollHeight, clientHeight } = event.currentTarget
                            isAtEnd.current = scrollHeight - scrollTop - clientHeight <= END_MARGIN
                        }}
                    >
                        {outputText}
                    </div>
                    {isRunning ? (
                        <div className="flex items-center justify-end gap-2">
                            <StopCommandButton />
                            <AlertDialog.Close className="button button-primary">Close</AlertDialog.Close>
                        </div>
                    ) : (
                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <span className="mr-auto">
                                <AbortOperationButton
                                    operation={operation}
                                    label="Abort rebase"
                                    blockedReason={stepBlockedReason}
                                    disabled={steps.runningStep !== null}
                                    onStep={onStep}
                                    runCommand={runCommand}
                                />
                            </span>
                            <RunAgainButton
                                command={command}
                                changedCount={changedCount}
                                steps={steps}
                                stepBlockedReason={stepBlockedReason}
                                onRun={onStep}
                            />
                            <button className="button button-primary" type="button" onClick={onGoToChanges}>
                                Go to Changes
                            </button>
                        </div>
                    )}
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
