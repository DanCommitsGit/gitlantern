import { createContext, useContext, useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import { formatCommand, stageAllAction, stageFilesAction } from '../../shared/git-actions'
import type { StageResult } from '../../shared/gitlantern-api'

export interface Staging {
    stageFiles(paths: string[]): void
    stageAll(): void
}

// Staging that stopped because conflicted files still have conflict markers.
export interface BlockedStaging {
    paths: string[]
    // The command that Stage anyway runs.
    command: string
    stageAnyway(): void
}

export const StagingContext = createContext<Staging | null>(null)

/** Stages through the main process, which stops when a conflicted file still has conflict markers. */
export function useStaging(): Staging {
    const staging = useContext(StagingContext)
    if (staging === null) throw new Error('useStaging needs a StagingContext')
    return staging
}

export function useStagingState(
    runCommand: (command: () => Promise<CommandRecord | null>) => Promise<CommandRecord | null>
): { staging: Staging; blocked: BlockedStaging | null; keepEditing(): void } {
    const [blocked, setBlocked] = useState<BlockedStaging | null>(null)

    function stage(
        stageWith: (allowConflictMarkers: boolean) => Promise<StageResult>,
        command: string
    ): void {
        void runCommand(async () => {
            const result = await stageWith(false)
            if (result.kind === 'staged') return result.record
            setBlocked({
                paths: result.paths,
                command,
                stageAnyway: () => {
                    setBlocked(null)
                    void runCommand(async () => {
                        const anywayResult = await stageWith(true)
                        return anywayResult.kind === 'staged' ? anywayResult.record : null
                    })
                }
            })
            return null
        })
    }

    return {
        staging: {
            stageFiles: (paths) =>
                stage(
                    (allow) => window.api.stageFiles(paths, allow),
                    formatCommand(stageFilesAction(paths).typedArguments)
                ),
            stageAll: () =>
                stage((allow) => window.api.stageAll(allow), formatCommand(stageAllAction().typedArguments))
        },
        blocked,
        keepEditing: () => setBlocked(null)
    }
}
