import type { ConflictSide } from '../../shared/git-actions'
import type { RepositoryStatus } from '../../shared/repository-types'

// The branch or commit on each side of the conflicts; null for a side with no name, as after `git stash pop`.
export interface ConflictSides {
    ours: string | null
    theirs: string | null
    isRebase: boolean
}

export function conflictSidesOf(status: RepositoryStatus): ConflictSides {
    const { operation } = status
    return operation === null
        ? { ours: status.branchName, theirs: null, isRebase: false }
        : { ours: operation.oursName, theirs: operation.theirsName, isRebase: operation.kind === 'rebase' }
}

/** "main", or git's own term for a side with no name. */
export function sideNameOf(sides: ConflictSides, side: ConflictSide): string {
    return sides[side] ?? side
}

/** "main (ours)", or "ours" alone for a side with no name. */
export function sideLabelOf(sides: ConflictSides, side: ConflictSide): string {
    const name = sides[side]
    return name === null ? side : `${name} (${side})`
}
