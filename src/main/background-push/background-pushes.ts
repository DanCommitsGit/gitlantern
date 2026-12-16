import { basename } from 'node:path'
import { pushTitleOf, type PushOutcome, type PushPopupContent } from '../../shared/push-outcome'
import type { AppDataStore } from '../repository-session'
import type { SettingsStore } from '../settings'
import { pushAlertFor } from './push-alert'
import { clearPushFailure, savePushFailure } from './push-failures'
import { PushTracker } from './push-tracker'

interface NotificationHandlers {
    onClick(): void
    /** The notification no longer needs the hidden window. */
    onDone(): void
    /** The system couldn't show the notification. */
    onFailed(): void
}

interface BackgroundPushDependencies {
    store: AppDataStore
    settingsStore: SettingsStore
    platform: string
    showPopup(content: PushPopupContent, onOpen: () => Promise<void>): void
    showNotification(title: string, body: string, handlers: NotificationHandlers): void
    /** Brings forward the hidden window with this id. */
    showWindow(windowId: number): void
    destroyWindow(windowId: number): void
    /** Resolves once a window for the folder exists. */
    openFolder(folder: string): Promise<void>
    /** Runs when no push is running anymore, before the last push's window is closed. */
    onAllFinished(): void
}

export interface BackgroundPushes {
    tracker: PushTracker
    /** Records that the window was hidden in place of being closed. */
    markHidden(windowId: number): void
    /** Records that the window is on screen again, or gone. */
    markShown(windowId: number): void
    hiddenWindowIds(): number[]
    /** Closes the hidden windows that have no push running and no notification about a push still to be dealt with. */
    closeIdleWindows(): void
}

/** Keeps track of the windows hidden until their push ends, and reports each push that ends in one. */
export function createBackgroundPushes(dependencies: BackgroundPushDependencies): BackgroundPushes {
    const { store } = dependencies
    const hidden = new Set<number>()
    // Hidden windows whose push has ended and is being reported. They close when the report is done.
    const reporting = new Set<number>()

    function closeIfStillHidden(windowId: number): void {
        if (!hidden.has(windowId) || tracker.isPushing(windowId)) return
        hidden.delete(windowId)
        reporting.delete(windowId)
        dependencies.destroyWindow(windowId)
    }

    function report(windowId: number, outcome: PushOutcome): void {
        reporting.add(windowId)
        const { repositoryPath } = outcome.target
        const failed = outcome.failure !== null
        const title = pushTitleOf(outcome)
        if (failed && repositoryPath !== '')
            savePushFailure(store, repositoryPath, `${title}\n${outcome.failure}`)

        const repositoryName = basename(repositoryPath)
        const open = async (): Promise<void> => {
            if (hidden.has(windowId)) dependencies.showWindow(windowId)
            else if (repositoryPath !== '') await dependencies.openFolder(repositoryPath)
        }
        // The popup opens before the window is closed, because closing the last window quits the app.
        const showPopup = (): void => {
            dependencies.showPopup({ title, repositoryName, failure: outcome.failure }, open)
            closeIfStillHidden(windowId)
        }
        const close = (): void => closeIfStillHidden(windowId)

        const alert = pushAlertFor(
            failed,
            {
                pushSuccessAlert: dependencies.settingsStore.get('pushSuccessAlert'),
                pushFailureAlert: dependencies.settingsStore.get('pushFailureAlert')
            },
            dependencies.platform
        )
        if (alert === 'popup') showPopup()
        else if (alert === 'nothing') close()
        else
            dependencies.showNotification(title, repositoryName, {
                onClick: () => void open(),
                onDone: close,
                onFailed: failed ? showPopup : close
            })
    }

    const tracker: PushTracker = new PushTracker((windowId, outcome) => {
        if (outcome.failure === null) clearPushFailure(store, outcome.target.repositoryPath)
        if (!tracker.hasPushes()) dependencies.onAllFinished()
        if (hidden.has(windowId)) report(windowId, outcome)
    })

    return {
        tracker,
        markHidden: (windowId) => void hidden.add(windowId),
        markShown: (windowId) => {
            hidden.delete(windowId)
            reporting.delete(windowId)
        },
        hiddenWindowIds: () => [...hidden],
        closeIdleWindows: () => {
            for (const windowId of [...hidden]) {
                if (!reporting.has(windowId)) closeIfStillHidden(windowId)
            }
        }
    }
}
