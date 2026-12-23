import { useEffect, useRef } from 'react'
import type { Operation } from '../../shared/repository-types'
import type { AmendState, CommitMessage } from './use-amend'
import { stopKeyOf } from './use-commit-message'

interface AmendAcrossStops {
    operation: Operation | null
    branchName: string | null
    headHash: string | null
    amendState: AmendState
    setAmend(amend: boolean): void
    // Replaces the message that comes back once git is done.
    keepTypedMessage(message: CommitMessage): void
    onNewStop(): void
}

// Where git stops to edit a commit, or at a command whose commit is the one to fix.
function startsAmending(operation: Operation | null): boolean {
    const pause = operation?.pause
    if (pause?.why === 'edit') return pause.isUntouched
    return pause?.why === 'command' && pause.outcome !== 'unknown' && pause.after !== null
}

/**
 * Unticks Amend when the commit it was ticked for is no longer the one to amend, and ticks it where git stops to edit
 * a commit, or at a command that ran after one.
 */
export function useAmendAcrossStops({
    operation,
    branchName,
    headHash,
    amendState,
    setAmend,
    keepTypedMessage,
    onNewStop
}: AmendAcrossStops): void {
    const stopKey = stopKeyOf(operation)
    // Starts with no stop, so a repository opened at a stop counts as newly stopped.
    const seen = useRef({ stopKey: null as string | null, branchName, headHash })
    useEffect(() => {
        const previous = seen.current
        seen.current = { stopKey, branchName, headHash }
        if (stopKey !== previous.stopKey) {
            // The form already has the new stop's message or the typed one, so unticking must not fill the form.
            if (previous.stopKey === null && amendState.typedMessage !== null) {
                keepTypedMessage(amendState.typedMessage)
            }
            amendState.clear()
            onNewStop()
            if (startsAmending(operation)) setAmend(true)
            return
        }
        // A status read while git was still working can hold an old HEAD. HEAD then reaching the commit being
        // amended isn't a move.
        const amendedHash = amendState.lastCommit?.shortHash
        const hasHeadMovedAtPause =
            operation?.pause !== undefined &&
            headHash !== previous.headHash &&
            amendedHash !== undefined &&
            !headHash?.startsWith(amendedHash)
        const hasSwitchedBranch = operation === null && branchName !== previous.branchName
        if (amendState.amend && (hasHeadMovedAtPause || hasSwitchedBranch)) setAmend(false)
    })
}
