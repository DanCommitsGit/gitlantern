import type { Remote } from '../../shared/repository-types'

// "a", "a and b", or "a, b and c".
function listOf(names: string[]): string {
    return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** What removing `remote` also changes on this computer, one sentence each. */
export function removedRemoteText(remote: Remote): string[] {
    const branchCount = remote.branches.length
    const branchText =
        branchCount === 1 ? '1 remote-tracking branch' : `${branchCount} remote-tracking branches`
    return [
        ...(branchCount === 0
            ? []
            : [`${branchText} (${remote.name}/…) will be deleted from this computer.`]),
        ...(remote.trackingBranchNames.length === 0
            ? []
            : [`${listOf(remote.trackingBranchNames)} will stop tracking ${remote.name}.`])
    ]
}
