import { useEffect, useRef, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import { NOTIFICATION_SOURCES } from '../../../shared/notifications'
import { resolveNotifications } from '../notifications/raise-notification'
import { reportReadError } from '../use-paged-commits'
import { createCommitReader, type CommitList, type CommitReader } from './commit-reader'

const SEARCH_DELAY_MILLISECONDS = 250

export interface CommitPickerList {
    // null until the first answer arrives.
    list: CommitList | null
    // Whether the listed commits belong to what is typed.
    isCurrent: boolean
    // Reads for what is typed without waiting.
    readNow(): void
}

/**
 * The commits of the commit picker. `stepId` is the row whose picker is open, and `onRecord` is left out while the
 * open row has no commit picker.
 */
export function useCommitPicker(
    stepId: string | null,
    onRecord: ((record: CommandRecord) => void) | undefined,
    query: string
): CommitPickerList {
    const [list, setList] = useState<CommitList | null>(null)
    const reader = useRef<CommitReader | null>(null)
    const search = query.trim()

    useEffect(() => {
        if (!onRecord) return
        const opened = createCommitReader({
            // A search asks for every match, so an old exact match isn't cut off behind newer loose ones.
            // shortcut: every match crosses from the main process, filter there if large repositories feel slow.
            readPage: (text) =>
                window.api.readCommitLog('all-branches', text, 0, text === '' ? 0 : Number.MAX_SAFE_INTEGER),
            readNamedCommit: (revision) => window.api.readRevisionCommit(revision),
            onList: (answer) => {
                resolveNotifications(NOTIFICATION_SOURCES.commitLog)
                setList(answer)
            },
            onRecord,
            onError: reportReadError
        })
        reader.current = opened
        return () => {
            opened.close()
            reader.current = null
            setList(null)
        }
    }, [stepId, onRecord])

    useEffect(() => {
        const opened = reader.current
        if (!opened) return
        const timer = setTimeout(() => opened.read(search), opened.hasRead ? SEARCH_DELAY_MILLISECONDS : 0)
        return () => clearTimeout(timer)
    }, [stepId, onRecord, search])

    return { list, isCurrent: list?.search === search, readNow: () => reader.current?.read(search) }
}
