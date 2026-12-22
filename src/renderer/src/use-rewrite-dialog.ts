import { useEffect, useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import type { RewriteDetails } from '../../shared/rewrite-types'
import { errorMessage } from './error-message'

interface RewriteDialogState<Details extends RewriteDetails> {
    // null until the commit has been read.
    details: Details | null
    movesBranches: boolean
    setMovesBranches(movesBranches: boolean): void
    // Why reading or rewriting failed.
    failure: string | null
    setFailure(failure: string): void
    isRunning: boolean
    // Runs the rewrite and returns what it gave, or null when it threw.
    run<Result extends { record: CommandRecord }>(rewrite: () => Promise<Result>): Promise<Result | null>
}

/** What the dialogs that rewrite a commit read, and how they run it. */
export function useRewriteDialog<Details extends RewriteDetails>(
    commitHash: string,
    // readDetails and onRead must be the same functions on every render.
    readDetails: (commitHash: string) => Promise<Details>,
    runCommand: (command: () => Promise<CommandRecord | null>) => Promise<CommandRecord | null>,
    onRead?: (details: Details) => void
): RewriteDialogState<Details> {
    const [details, setDetails] = useState<Details | null>(null)
    const [movesBranches, setMovesBranches] = useState(false)
    const [failure, setFailure] = useState<string | null>(null)
    const [isRunning, setIsRunning] = useState(false)

    useEffect(() => {
        let isCurrent = true
        readDetails(commitHash).then(
            (read) => {
                if (!isCurrent) return
                setDetails(read)
                setMovesBranches(read.movesBranchesByDefault)
                onRead?.(read)
            },
            (error: unknown) => isCurrent && setFailure(errorMessage(error))
        )
        return () => {
            isCurrent = false
        }
    }, [commitHash, readDetails, onRead])

    async function run<Result extends { record: CommandRecord }>(
        rewrite: () => Promise<Result>
    ): Promise<Result | null> {
        setIsRunning(true)
        setFailure(null)
        let result = null as Result | null
        await runCommand(async () => {
            try {
                result = await rewrite()
                return result.record
            } catch (error) {
                setFailure(errorMessage(error))
                return null
            }
        })
        setIsRunning(false)
        return result
    }

    return { details, movesBranches, setMovesBranches, failure, setFailure, isRunning, run }
}
