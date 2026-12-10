import { useEffect, useRef } from 'react'
import type { CommitMessage } from '../../shared/commit-message'
import { logError } from './report-errors'

const SAVE_DELAY_MS = 500

function saveDraft(repositoryPath: string, message: CommitMessage): void {
    window.api.saveCommitDraft(repositoryPath, message).catch(logError)
}

/**
 * Saves the commit form's message for the repository a moment after typing stops, and right away when the form
 * closes or the window unloads. Nothing is saved while `canSave` is false, so the last saved draft stays.
 */
export function useCommitDraft(repositoryPath: string, message: CommitMessage, canSave: boolean): void {
    const pending = useRef<CommitMessage | null>(null)

    useEffect(() => {
        if (!canSave) return
        pending.current = message
        const timer = setTimeout(() => {
            pending.current = null
            saveDraft(repositoryPath, message)
        }, SAVE_DELAY_MS)
        return () => clearTimeout(timer)
    }, [repositoryPath, message, canSave])

    useEffect(() => {
        function savePending(): void {
            if (pending.current === null) return
            saveDraft(repositoryPath, pending.current)
            pending.current = null
        }
        window.addEventListener('pagehide', savePending)
        return () => {
            window.removeEventListener('pagehide', savePending)
            savePending()
        }
    }, [repositoryPath])
}
