import { useRef, useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import type { CommitRequest } from '../../shared/commit-options'
import {
    amendAndContinue,
    continueOperation,
    runCommandAgain,
    skipOperation,
    type AmendOutcome,
    type RunCommand
} from './operation-actions'
import type { CommitMessage } from './use-amend'

export type OperationStep = 'continue' | 'skip' | 'amend-and-continue' | 'split' | 'run-again'

export interface OperationSteps {
    // The step git is running, or null.
    runningStep: OperationStep | null
    continueOperation(message: CommitMessage): Promise<void>
    skipOperation(): Promise<void>
    runCommandAgain(command: string): Promise<void>
    // Resolves with null when git didn't run.
    splitCommit(): Promise<CommandRecord | null>
    // Resolves with null when the step didn't run.
    amendAndContinue(request: CommitRequest): Promise<AmendOutcome | null>
}

/** Runs one step of a stopped operation at a time, for the buttons of both the banner and the commit form. */
export function useOperationSteps(
    runCommand: RunCommand,
    onRecord: (record: CommandRecord) => void
): OperationSteps {
    const [runningStep, setRunningStep] = useState<OperationStep | null>(null)
    // A second click before the buttons turn off would also act on the commit git stops at next.
    const isRunning = useRef(false)

    async function runStep<Result>(step: OperationStep, run: () => Promise<Result>): Promise<Result | null> {
        if (isRunning.current) return null
        isRunning.current = true
        setRunningStep(step)
        try {
            return await run()
        } finally {
            isRunning.current = false
            setRunningStep(null)
        }
    }

    return {
        runningStep,
        continueOperation: async (message) => {
            await runStep('continue', () => continueOperation(runCommand, message))
        },
        skipOperation: async () => {
            await runStep('skip', () => skipOperation(runCommand))
        },
        runCommandAgain: async (command) => {
            await runStep('run-again', () => runCommandAgain(runCommand, command))
        },
        splitCommit: () => runStep('split', () => runCommand(() => window.api.splitCommit())),
        amendAndContinue: (request) =>
            runStep('amend-and-continue', () => amendAndContinue(runCommand, onRecord, request))
    }
}
