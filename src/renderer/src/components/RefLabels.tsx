import type { Commit, CommitRef } from '../../../shared/history-types'
import { branchMenuItems, type BranchMenu } from '../branch-menu-items'
import { lineLabelClass } from '../graph-drawing'
import { ContextMenu } from './ContextMenu'

// A local branch, including the current one; not a detached HEAD.
function isLocalBranch(ref: CommitRef): boolean {
    return ref.kind === 'branch' || (ref.kind === 'head' && ref.name !== 'HEAD')
}

export function RefLabels({
    commit,
    branchMenu,
    lineColor
}: {
    commit: Commit
    branchMenu: BranchMenu
    // The color of the commit's line in the graph, which branch labels take; null when the graph is hidden.
    lineColor: number | null
}): React.JSX.Element {
    return (
        <>
            {commit.refs.map((ref) => {
                const label = (
                    <span
                        key={`${ref.kind} ${ref.name}`}
                        className={
                            lineColor !== null && (ref.kind === 'branch' || ref.kind === 'remote')
                                ? `ref-label ${lineLabelClass(lineColor)}`
                                : 'ref-label'
                        }
                        data-kind={ref.kind}
                    >
                        <span className="centered-label">{ref.name}</span>
                    </span>
                )
                return isLocalBranch(ref) ? (
                    <ContextMenu
                        key={`${ref.kind} ${ref.name}`}
                        items={branchMenuItems(ref.name, branchMenu)}
                    >
                        {label}
                    </ContextMenu>
                ) : (
                    label
                )
            })}
        </>
    )
}
