import type { ConflictSide } from '../../shared/git-actions'
import type { RepositoryStatus } from '../../shared/repository-types'

// The branch or commit on each side of the conflicts; null for a side with no name, as after `git stash pop`.
export interface ConflictSides {
    ours: string | null
    theirs: string | null
    isRebase: boolean
    // The rebase is onto the branch's own history.
    isInPlace: boolean
    // Such a rebase stopped on a merge.
    isMerge: boolean
}

export function conflictSidesOf(status: RepositoryStatus): ConflictSides {
    const { operation } = status
    if (operation === null) {
        return { ours: status.branchName, theirs: null, isRebase: false, isInPlace: false, isMerge: false }
    }
    const isRebase = operation.kind === 'rebase'
    const { stoppedAt } = operation
    if (operation.inPlace !== undefined && stoppedAt !== null) {
        const { mergedName } = operation.inPlace
        return {
            ours: `commits before ${stoppedAt.shortHash}`,
            theirs: mergedName ?? stoppedAt.shortHash,
            isRebase,
            isInPlace: true,
            isMerge: mergedName !== undefined
        }
    }
    return {
        ours: operation.oursName,
        theirs: operation.theirsName,
        isRebase,
        isInPlace: false,
        isMerge: false
    }
}

/** "main", or git's own term for a side with no name. */
export function sideNameOf(sides: ConflictSides, side: ConflictSide): string {
    return sides[side] ?? side
}

/** The side's name as it starts a label or sentence, such as "Ours" or "Commits before a1b2c3d". */
export function capitalizedSideNameOf(sides: ConflictSides, side: ConflictSide): string {
    const name = sideNameOf(sides, side)
    // A branch name keeps its own case.
    const isWords = sides[side] === null || (sides.isInPlace && side === 'ours')
    return isWords ? name[0].toUpperCase() + name.slice(1) : name
}

/** "main (ours)", or "ours" alone for a side with no name. */
export function sideLabelOf(sides: ConflictSides, side: ConflictSide, startsText = true): string {
    if (sides[side] === null) return side
    const name = startsText ? capitalizedSideNameOf(sides, side) : sideNameOf(sides, side)
    return `${name} (${side})`
}
