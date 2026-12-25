import { useMemo } from 'react'
import type { CommitRef } from '../../shared/history-types'
import type { RepositoryStatus } from '../../shared/repository-types'
import { graphColorRefsOf } from './graph-color-refs'
import { useBranchBase } from './use-branch-base'

/** The refs where a graph line takes a new color on the current branch; see graphColorRefsOf. */
export function useGraphColorRefs({ branchName, upstream }: RepositoryStatus): readonly CommitRef[] {
    const branchBase = useBranchBase(branchName)
    return useMemo(
        () => graphColorRefsOf({ branchName, upstream }, branchBase),
        [branchName, upstream, branchBase]
    )
}
