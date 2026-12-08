import type { Commit, CommitRef } from '../../../shared/history-types'
import { branchMenuItems, type BranchMenu } from '../branch-menu-items'
import { RowMenu } from './RowMenu'

// A local branch, including the current one; not a detached HEAD.
function isLocalBranch(ref: CommitRef): boolean {
    return ref.kind === 'branch' || (ref.kind === 'head' && ref.name !== 'HEAD')
}

export function RefLabels({
    commit,
    branchMenu
}: {
    commit: Commit
    branchMenu: BranchMenu
}): React.JSX.Element {
    return (
        <>
            {commit.refs.map((ref) => {
                const label = (
                    <span key={`${ref.kind} ${ref.name}`} className="ref-label" data-kind={ref.kind}>
                        <span className="truncate">{ref.name}</span>
                    </span>
                )
                return isLocalBranch(ref) ? (
                    <RowMenu key={`${ref.kind} ${ref.name}`} items={branchMenuItems(ref.name, branchMenu)}>
                        {label}
                    </RowMenu>
                ) : (
                    label
                )
            })}
        </>
    )
}
