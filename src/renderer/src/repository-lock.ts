import { createContext, useContext } from 'react'

// While a rebase runs a command, nothing else may change the repository.

export const COMMAND_RUNNING_REASON = 'Wait for the command to finish, or stop it'

// The git commands the app offers that only read.
const READING_COMMAND = /^git (diff|log|show|blame|status|cat-file|range-diff|reflog( show)?($| [^ed]))/

/** Whether the command a control shows would change the repository. */
export function changesRepository(typedCommand: string): boolean {
    return /^(\S+=\S+ )*git /.test(typedCommand) && !READING_COMMAND.test(typedCommand)
}

/** Why the repository can't be changed now, or null when it can. */
export const RepositoryLockContext = createContext<string | null>(null)

/** `reason` when `typedCommand` would change the repository, or else null. */
export function lockReasonOf(reason: string | null, typedCommand: string | null): string | null {
    return typedCommand !== null && changesRepository(typedCommand) ? reason : null
}

/** Why a control that shows `typedCommand` can't be used now, or null when it can. */
export function useLockReason(typedCommand: string | null): string | null {
    return lockReasonOf(useContext(RepositoryLockContext), typedCommand)
}
