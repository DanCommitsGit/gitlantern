import type { Commit, CommitRef } from '../../shared/history-types'
import type { RepositoryStatus } from '../../shared/repository-types'

/** The refs where a graph line takes a new color: the current branch, its upstream and the branch it was made from. */
export function graphColorRefsOf(
    status: Pick<RepositoryStatus, 'branchName' | 'upstream'>,
    base: CommitRef | null
): CommitRef[] {
    if (status.branchName === null) return []
    const upstream: CommitRef | null =
        status.upstream === null ? null : { kind: 'remote', name: status.upstream }
    const isBaseShown =
        base !== null &&
        !(base.kind === 'remote' && base.name === status.upstream) &&
        !(base.kind === 'branch' && base.name === status.branchName)
    return [
        { kind: 'head', name: status.branchName },
        ...(upstream === null ? [] : [upstream]),
        ...(isBaseShown ? [base] : [])
    ]
}

export function hasGraphColorRef(commit: Pick<Commit, 'refs'>, colorRefs: readonly CommitRef[]): boolean {
    return commit.refs.some((ref) =>
        colorRefs.some((colorRef) => colorRef.kind === ref.kind && colorRef.name === ref.name)
    )
}
