import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import type { Branch, FileDiff, Remote, RepositoryStatus, Stash, Tag } from '../../shared/repository-types'
import {
    resolveCheckboxSelection,
    resolveSelectedChange,
    type FileSelection,
    type SelectedChange
} from './selected-change'
import { errorMessage } from './error-message'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { tagsWithRemoteState } from '../../shared/remote-choice'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'
import { useSettings } from './settings/settings-context'
import type { TypedCommandHold } from './typed-command/typed-command-hold'

export interface RepositoryState {
    status: RepositoryStatus | null
    branches: Branch[]
    // Newest first.
    stashes: Stash[]
    // Newest first.
    tags: Tag[]
    // In the order they're configured.
    remotes: Remote[]
    selected: SelectedChange | null
    diff: FileDiff | null
    /** Goes up each time the repository is read again, so other views can read again too. */
    refreshCount: number
    select(selection: FileSelection): void
    showLargeDiff(): void
    reportError(error: unknown): void
    // A command that returns null ran no git command, so nothing is added to the command history.
    runCommand(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null>
}

function reportError(error: unknown, source?: string): void {
    raiseNotification('error', errorMessage(error), source)
}

export function useRepositoryState(
    onRecord: (record: CommandRecord) => void,
    typedCommandHold: RefObject<TypedCommandHold>
): RepositoryState {
    const [status, setStatus] = useState<RepositoryStatus | null>(null)
    const [branches, setBranches] = useState<Branch[]>([])
    const [stashes, setStashes] = useState<Stash[]>([])
    const [tags, setTags] = useState<Tag[]>([])
    const [remotes, setRemotes] = useState<Remote[]>([])
    const [selection, setSelection] = useState<FileSelection | null>(null)
    const [diff, setDiff] = useState<FileDiff | null>(null)
    const [largeDiffPath, setLargeDiffPath] = useState<string | null>(null)
    const [refreshCount, setRefreshCount] = useState(0)
    const { fileListStyle, refreshTrigger, refreshOnlyWhenFocused, ignoreWhitespace } = useSettings().settings
    // Commands still running. Their own changes are read once they finish, not as the files change.
    const runningCommandCount = useRef(0)
    // A change that came while the window wasn't focused, to read when the window is focused again.
    const hasChangeWhileUnfocused = useRef(false)

    const refresh = useCallback(() => {
        return Promise.all([
            window.api.readStatus(),
            window.api.readBranches(),
            window.api.readTags(),
            window.api.readStashes(),
            window.api.readRemotes()
        ]).then(
            ([nextStatus, nextBranches, nextTagList, nextStashes, nextRemotes]) => {
                setStatus(nextStatus)
                setBranches(nextBranches)
                setTags(tagsWithRemoteState(nextTagList, nextStatus))
                setStashes(nextStashes)
                setRemotes(nextRemotes)
                setRefreshCount((count) => count + 1)
                resolveNotifications(NOTIFICATION_SOURCES.repositoryStatus)
            },
            (error) => reportError(error, NOTIFICATION_SOURCES.repositoryStatus)
        )
    }, [])

    useEffect(() => {
        void refresh()
    }, [refresh])

    useEffect(() => {
        function refreshOnFocus(): void {
            // A running command's changes are read once it finishes.
            if (runningCommandCount.current > 0 || typedCommandHold.current === 'held') return
            const hasWaitingChange = hasChangeWhileUnfocused.current && refreshTrigger === 'repository-change'
            hasChangeWhileUnfocused.current = false
            if (refreshTrigger === 'focus' || hasWaitingChange) void refresh()
        }
        window.addEventListener('focus', refreshOnFocus)
        return () => window.removeEventListener('focus', refreshOnFocus)
    }, [refresh, refreshTrigger, typedCommandHold])

    useEffect(
        () =>
            window.api.onRepositoryChanged(() => {
                if (runningCommandCount.current > 0 || typedCommandHold.current === 'held') return
                const isAfterTypedCommand = typedCommandHold.current === 'read-next'
                typedCommandHold.current = 'free'
                if (!isAfterTypedCommand && refreshOnlyWhenFocused && !document.hasFocus()) {
                    hasChangeWhileUnfocused.current = true
                    return
                }
                void refresh()
            }),
        [refresh, refreshOnlyWhenFocused, typedCommandHold]
    )

    // A rebase's commands change git's state while the step that runs them is still waiting.
    useEffect(
        () =>
            window.api.onCommandProgress(() => {
                if (typedCommandHold.current !== 'held') void refresh()
            }),
        [refresh, typedCommandHold]
    )

    const selected = useMemo(() => {
        if (status === null) return null
        return fileListStyle === 'checkboxes'
            ? resolveCheckboxSelection(status, selection)
            : resolveSelectedChange(status, selection)
    }, [status, selection, fileListStyle])

    useEffect(() => {
        if (selected === null) return

        let isCurrent = true
        const showLarge = largeDiffPath === selected.change.path
        window.api.readDiff(selected.change, selected.staged, showLarge, ignoreWhitespace).then(
            (nextDiff) => {
                if (!isCurrent) return
                setDiff(nextDiff)
                resolveNotifications(NOTIFICATION_SOURCES.fileDiff)
            },
            (error) => {
                if (isCurrent) reportError(error, NOTIFICATION_SOURCES.fileDiff)
            }
        )
        return () => {
            isCurrent = false
        }
    }, [selected, largeDiffPath, ignoreWhitespace])

    const runCommand = useCallback(
        async (command: () => Promise<CommandRecord | null>) => {
            runningCommandCount.current++
            try {
                const record = await command()
                if (record !== null) onRecord(record)
                return record
            } catch (error) {
                reportError(error)
                return null
            } finally {
                runningCommandCount.current--
                await refresh()
            }
        },
        [onRecord, refresh]
    )

    return {
        status,
        branches,
        stashes,
        tags,
        remotes,
        selected,
        diff: selected === null ? null : diff,
        refreshCount,
        select: setSelection,
        showLargeDiff: () => setLargeDiffPath(selected?.change.path ?? null),
        reportError,
        runCommand
    }
}
