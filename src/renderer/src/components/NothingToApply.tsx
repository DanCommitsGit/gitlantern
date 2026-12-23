import { placeName, type RebaseList, type RebaseOnto } from '../../../shared/rebase-list'
import { currentBranchLabel } from '../branch-join-text'
import { everyCommitText, moveForwardText } from '../rebase-list-text'

/** Shown in place of the rows when where the list is rebased onto has every commit already. */
export function NothingToApply({ list, onto }: { list: RebaseList; onto: RebaseOnto }): React.JSX.Element {
    const ontoName = placeName(onto)
    const branchName = currentBranchLabel(list.branchName)
    return (
        <div className="list-scroll p-3 wrap-anywhere">
            <p>{everyCommitText(ontoName, branchName)}</p>
            {onto.commitHash !== list.headHash && (
                <p className="text-ink-2">{moveForwardText(ontoName, branchName)}</p>
            )}
        </div>
    )
}
