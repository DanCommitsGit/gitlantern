import type { OperationKind } from '../repository-types'
import type { GitCommand } from './read-git-command'

/** What a command would act on. */
export interface CommandSituation {
    // The merge, rebase, cherry-pick or revert that is stopped.
    operation: OperationKind | null
    hasConflicts: boolean
    isBisecting: boolean
    hasUncommittedChanges: boolean
    currentBranch: string | null
    pushRemote: string | null
}

/** Why Undo covers nothing right now, such as "during a merge", or null when it can. */
export function whenUndoIsOff(situation: CommandSituation): string | null {
    if (situation.operation !== null) return `during a ${situation.operation}`
    if (situation.hasConflicts) return 'while files have conflicts'
    if (situation.isBisecting) return 'during a bisect'
    return null
}

/** True when git's own options point the command at another folder than the open repository. */
export function actsElsewhere({ options }: GitCommand): boolean {
    return options.some(
        (option) =>
            /^(-C|--bare)$|^--(git-dir|work-tree)(=|$)/.test(option) ||
            /^core\.(worktree|bare)=/i.test(option)
    )
}
