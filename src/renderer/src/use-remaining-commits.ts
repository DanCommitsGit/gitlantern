import { useEffect, useEffectEvent, useReducer, useRef, useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import type { CommitMessage } from '../../shared/commit-message'
import type { RepositoryStatus } from '../../shared/repository-types'
import { errorMessage } from './error-message'
import type { ListEditAction } from './list-edit-state'
import type { ListProblem } from './rebase-list-request'
import {
    isRemainingChanged,
    remainingProblem,
    remainingReducer,
    remainingRequest,
    type FormMessage,
    withFormMessage,
    type RemainingList
} from './remaining-commits-state'
import { EDIT_LIST_COMMAND } from './remaining-commits-text'

export interface RemainingCommitsOptions {
    status: RepositoryStatus
    // The commit form's message for the stopped commit, when it was edited.
    formMessage: FormMessage | null
    refreshCount: number
    runCommand(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null>
    onEditedChange(isEdited: boolean): void
    onRunningChange(isRunning: boolean): void
    // Takes the message saved for the commit git stopped at, or null for git's own.
    onSaved(stoppedMessage: CommitMessage | null): void
    // The rebase is over or has no commits left, and the list had no changes.
    onOver(): void
}

export interface RemainingCommitsModel {
    // null until the list has been read.
    remaining: RemainingList | null
    dispatch(action: ListEditAction): void
    problem: ListProblem | null
    // Why reading or saving failed.
    failure: string | null
    isRunning: boolean
    save(): void
}

/** The remaining commits of a stopped rebase: reading them, following git's list and saving. */
export function useRemainingCommits({
    status,
    formMessage,
    refreshCount,
    runCommand,
    onEditedChange,
    onRunningChange,
    onSaved,
    onOver
}: RemainingCommitsOptions): RemainingCommitsModel {
    const [remaining, dispatch] = useReducer(remainingReducer, null)
    const [failure, setFailure] = useState<string | null>(null)
    const [isRunning, setIsRunning] = useState(false)
    const latestReadNumber = useRef(0)

    const isChanged = remaining !== null && isRemainingChanged(remaining, formMessage)
    const shown = remaining && withFormMessage(remaining, formMessage)
    const reportEdited = useEffectEvent((edited: boolean) => onEditedChange(edited))
    useEffect(() => reportEdited(isChanged), [isChanged])

    const rebase = status.operation?.kind === 'rebase' ? status.operation : undefined
    const hasRemainingCommits = rebase?.hasRemainingCommits === true
    const commitsLeft = rebase?.commitsLeft

    const closeUnchanged = useEffectEvent(() => {
        if (!isChanged && !isRunning) onOver()
    })
    // Reads the list on opening and after each change to the repository, so a list nobody changed follows git's.
    const read = useEffectEvent(() => {
        if (isRunning) return
        if (!hasRemainingCommits) {
            closeUnchanged()
            return
        }
        const readNumber = ++latestReadNumber.current
        window.api.readRemainingCommits().then(
            (commits) => {
                if (readNumber !== latestReadNumber.current) return
                setFailure(null)
                dispatch({ type: 'read', read: commits })
            },
            (error: unknown) => {
                if (readNumber !== latestReadNumber.current) return
                if (remaining === null) setFailure(errorMessage(error))
                else closeUnchanged()
            }
        )
    })
    useEffect(() => read(), [refreshCount, hasRemainingCommits, commitsLeft])

    async function save(): Promise<void> {
        if (shown === null || remainingProblem(remaining!, formMessage) !== null || isRunning) return
        const request = remainingRequest(shown.read, shown.list)
        // An answer to an earlier read says nothing about the list once git has the saved one.
        latestReadNumber.current++
        setIsRunning(true)
        onRunningChange(true)
        setFailure(null)
        const record = await runCommand(async () => {
            try {
                return await window.api.saveRemainingCommits(request)
            } catch (error) {
                setFailure(errorMessage(error))
                return null
            }
        })
        setIsRunning(false)
        onRunningChange(false)
        if (record === null) return
        if (record.exitCode === 0) onSaved(request.stoppedMessage)
        else setFailure(record.output || `${EDIT_LIST_COMMAND} failed`)
    }

    return {
        remaining: shown,
        dispatch,
        problem: remaining === null ? null : remainingProblem(remaining, formMessage),
        failure,
        isRunning,
        save: () => void save()
    }
}
