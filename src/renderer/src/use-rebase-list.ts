import { useEffect, useEffectEvent, useReducer, useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import { formatCommand } from '../../shared/git-actions'
import type {
    RebaseList,
    RebaseListFrom,
    RebasePreview,
    RebaseRequest,
    RebaseResult
} from '../../shared/rebase-list'
import { rewriteTypedArguments } from '../../shared/rewrite-actions'
import type { RepositoryStatus } from '../../shared/repository-types'
import { errorMessage } from './error-message'
import { warnAboutStashConflict } from './operation-actions'
import { effectsOf, isEdited, listProblem, requestLines, type RebaseEffects } from './rebase-list-request'
import { rebaseListReducer, type RebaseListAction, type RebaseListState } from './rebase-list-state'

// How many rows "Show older commits" adds.
const OLDER_ROW_COUNT = 10

// How long the list has to stay as it is before git is asked what running it would run into.
const PREVIEW_DELAY_MILLISECONDS = 400

export interface RebaseListOptions {
    from: RebaseListFrom
    status: RepositoryStatus
    runCommand(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null>
    onEditedChange(isEdited: boolean): void
    onRunningChange(isRunning: boolean): void
    // Git stopped partway, to be continued or aborted.
    onStopped(result: RebaseResult): void
    // `selectedHash` is the new hash of the selected row, or null when the row was dropped.
    onFinished(result: RebaseResult, selectedHash: string | null): void
}

export interface RebaseListModel {
    // null until the list has been read.
    state: RebaseListState | null
    dispatch(action: RebaseListAction): void
    effects: RebaseEffects | null
    // What running the list as it is now would run into, or null while that isn't known.
    preview: RebasePreview | null
    movesBranches: boolean
    setMovesBranches(movesBranches: boolean): void
    typedCommand: string
    // Why reading or running failed.
    failure: string | null
    isRunning: boolean
    showOlder(): void
    start(): void
}

/** The interactive rebase list: reading it, previewing what it would do and running it. */
export function useRebaseList({
    from,
    status,
    runCommand,
    onEditedChange,
    onRunningChange,
    onStopped,
    onFinished
}: RebaseListOptions): RebaseListModel {
    const [state, dispatch] = useReducer(rebaseListReducer, null)
    const [chosenMovesBranches, setMovesBranches] = useState<boolean | null>(null)
    const [preview, setPreview] = useState<{ key: string; read?: RebasePreview; failure?: string } | null>(
        null
    )
    const [failure, setFailure] = useState<string | null>(null)
    const [isRunning, setIsRunning] = useState(false)

    const isListEdited = state !== null && isEdited(state)
    const reportEdited = useEffectEvent((edited: boolean) => onEditedChange(edited))
    useEffect(() => reportEdited(isListEdited), [isListEdited])

    const lines = state === null ? null : requestLines(state)
    const effects = state === null || lines === null ? null : effectsOf(state, lines)
    const movesBranches = chosenMovesBranches ?? state?.list.movesBranchesByDefault ?? false
    const request: RebaseRequest | null =
        state === null || lines === null
            ? null
            : {
                  headHash: state.list.headHash,
                  baseHash: state.list.baseHash,
                  lines,
                  movesOtherBranches: movesBranches
              }
    const problem = state === null || lines === null ? null : listProblem(state, lines)
    // Messages change neither conflicts nor stashing, so they aren't in the key.
    const previewKey =
        request === null || problem !== null || status.operation !== null || isRunning
            ? null
            : JSON.stringify([
                  request.headHash,
                  request.lines.map((line) => [line.commitHash, line.kind === 'commit' && line.action])
              ])

    const readPreview = useEffectEvent((key: string, isCurrent: () => boolean) => {
        if (request === null) return
        window.api.readRebasePreview(request).then(
            (read) => isCurrent() && setPreview({ key, read }),
            (error: unknown) => isCurrent() && setPreview({ key, failure: errorMessage(error) })
        )
    })
    useEffect(() => {
        if (previewKey === null) return
        let isCurrent = true
        const timer = setTimeout(() => readPreview(previewKey, () => isCurrent), PREVIEW_DELAY_MILLISECONDS)
        return () => {
            isCurrent = false
            clearTimeout(timer)
        }
    }, [previewKey])

    function load(list: Promise<RebaseList>, type: 'loaded' | 'older'): void {
        list.then(
            (read) => {
                setFailure(null)
                const selectHash = 'oldestHash' in from && state === null ? from.oldestHash : undefined
                dispatch(type === 'older' ? { type, list: read } : { type, list: read, selectHash })
            },
            (error: unknown) => setFailure(errorMessage(error))
        )
    }

    // Reads the list on opening, and again when the branch moves under a list nobody has changed.
    const read = useEffectEvent(() => {
        if (isRunning) return
        if (state === null) {
            load(window.api.readRebaseList(from), 'loaded')
            return
        }
        const { headHash, branchName, rows } = state.list
        if (isListEdited || (headHash === status.headHash && branchName === status.branchName)) return
        // The oldest row can have left the branch, and then the same number of commits is listed.
        load(
            window.api
                .readRebaseList({ oldestHash: rows[rows.length - 1].hash })
                .catch(() => window.api.readRebaseList({ count: rows.length })),
            'loaded'
        )
    })
    useEffect(() => read(), [status.headHash, status.branchName])

    // A preview of the list as it was before the last change says nothing about the list now.
    const currentPreview = preview !== null && preview.key === previewKey ? preview : null

    const typedCommand = formatCommand(
        state === null
            ? ['rebase', '-i']
            : rewriteTypedArguments({
                  parentHash: state.list.baseHash,
                  hasMerge: state.list.rows.some((row) => row.isMerge),
                  movesOtherBranches: effects!.movableBranches.length === 0 ? null : movesBranches
              })
    )

    async function start(): Promise<void> {
        if (state === null || request === null || problem !== null || isRunning) return
        setIsRunning(true)
        onRunningChange(true)
        setFailure(null)
        let result = null as RebaseResult | null
        await runCommand(async () => {
            try {
                result = await window.api.runRebaseList(request)
                return result.record
            } catch (error) {
                setFailure(errorMessage(error))
                return null
            }
        })
        setIsRunning(false)
        onRunningChange(false)
        if (result === null) return
        if (result.hasStashConflict) warnAboutStashConflict()
        if (result.isStopped) onStopped(result)
        else if (result.record.exitCode !== 0) {
            setFailure(result.record.output || `${typedCommand} failed`)
        } else {
            const shown = request.lines.find((line) => line.commitHash === state.shownHash)
            const isDropped = shown?.kind === 'commit' && shown.action === 'drop'
            onFinished(result, isDropped ? null : (result.newHashes?.[state.shownHash] ?? state.shownHash))
        }
    }

    return {
        state,
        dispatch,
        effects,
        preview: currentPreview?.read ?? null,
        movesBranches,
        setMovesBranches,
        typedCommand,
        failure: failure ?? currentPreview?.failure ?? null,
        isRunning,
        showOlder: () => {
            if (state === null) return
            const list = window.api.readRebaseList({ count: state.list.rows.length + OLDER_ROW_COUNT })
            load(list, isListEdited ? 'older' : 'loaded')
        },
        start: () => void start()
    }
}
