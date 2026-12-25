import { defaultPushRemoteOf } from '../publish-target'
import type { RepositoryStatus } from '../repository-types'
import type { CommandSituation } from './command-situation'

export function situationOf(status: RepositoryStatus, isBisecting: boolean): CommandSituation {
    return {
        operation: status.operation?.kind ?? null,
        hasConflicts: status.unstaged.some((change) => change.status === 'U'),
        isBisecting,
        hasUncommittedChanges: status.staged.length > 0 || status.unstaged.length > 0,
        currentBranch: status.branchName,
        pushRemote: defaultPushRemoteOf(status)
    }
}
