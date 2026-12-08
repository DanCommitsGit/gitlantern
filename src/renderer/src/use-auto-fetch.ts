import { useEffect, useRef } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { isSignInFailure } from '../../shared/sign-in-failure'
import { errorMessage } from './error-message'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'
import { useSettings } from './settings/settings-context'

const SIGN_IN_PAUSE_MESSAGE =
    "Git couldn't sign in to the remote, so automatic fetching is paused for this repository. It starts again after a Fetch, Pull or Push that works."

// Kept outside the hook so the pause lasts when the window switches to another repository and back.
const pausedRepositoryPaths = new Set<string>()

interface AutoFetchOptions {
    repositoryPath: string
    canFetch: boolean
    /** Runs git fetch without adding it to the command history, and resolves to null when it couldn't run. */
    fetchQuietly(): Promise<CommandRecord | null>
}

/** Fetches on the interval in the autoFetchInterval setting. Call `resume` when a fetch, pull or push the user ran succeeds. */
export function useAutoFetch(options: AutoFetchOptions): { resume(): void } {
    const { autoFetchInterval, autoFetchOnlyWhenFocused } = useSettings().settings
    const latest = useRef({ ...options, autoFetchOnlyWhenFocused })

    useEffect(() => {
        latest.current = { ...options, autoFetchOnlyWhenFocused }
    })

    useEffect(() => {
        if (autoFetchInterval === 'never') return

        async function fetchIfReady(): Promise<void> {
            const { repositoryPath, canFetch, fetchQuietly, autoFetchOnlyWhenFocused } = latest.current
            if (!canFetch || pausedRepositoryPaths.has(repositoryPath)) return
            if (autoFetchOnlyWhenFocused && !document.hasFocus()) return

            let record: CommandRecord | null
            try {
                record = await fetchQuietly()
            } catch (error) {
                raiseNotification('error', errorMessage(error), NOTIFICATION_SOURCES.autoFetch)
                return
            }
            if (record === null) return

            if (record.exitCode === 0) {
                resolveNotifications(NOTIFICATION_SOURCES.autoFetch)
            } else if (isSignInFailure(record.output)) {
                pausedRepositoryPaths.add(repositoryPath)
                raiseNotification('error', SIGN_IN_PAUSE_MESSAGE, NOTIFICATION_SOURCES.autoFetch)
            } else {
                raiseNotification(
                    'error',
                    `Automatic fetch failed: ${record.output || `${record.typedCommand} failed`}`,
                    NOTIFICATION_SOURCES.autoFetch
                )
            }
        }

        const timer = setInterval(() => void fetchIfReady(), Number(autoFetchInterval) * 60_000)
        return () => clearInterval(timer)
    }, [autoFetchInterval])

    return {
        resume() {
            pausedRepositoryPaths.delete(latest.current.repositoryPath)
            resolveNotifications(NOTIFICATION_SOURCES.autoFetch)
        }
    }
}
