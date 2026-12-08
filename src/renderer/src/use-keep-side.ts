import type { CommandRecord } from '../../shared/command-record'
import { checkoutSideAction, stageFilesAction, type ConflictSide } from '../../shared/git-actions'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { previewActions, type CommandPreview } from './command-preview'
import { sideNameOf, type ConflictSides } from './conflict-sides'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'
import { useStaging } from './use-staging'

export function keepSidePreview(sides: ConflictSides, side: ConflictSide, path: string): CommandPreview {
    return previewActions(
        [checkoutSideAction(side, [path]), stageFilesAction([path])],
        `Keeps the version from ${sideNameOf(sides, side)} and marks the conflict as resolved`
    )
}

/** Replaces a conflicted file with one side's whole version, then stages it. */
export function useKeepSide(
    runCommand: (command: () => Promise<CommandRecord | null>) => Promise<CommandRecord | null>
): (path: string, side: ConflictSide) => Promise<void> {
    const staging = useStaging()
    return async (path, side) => {
        const record = await runCommand(() => window.api.checkoutConflictSide([path], side))
        if (record === null) return
        if (record.exitCode === 0) {
            resolveNotifications(NOTIFICATION_SOURCES.conflicts)
            staging.stageFiles([path])
        } else {
            raiseNotification(
                'error',
                record.output || `${record.typedCommand} failed`,
                NOTIFICATION_SOURCES.conflicts
            )
        }
    }
}
