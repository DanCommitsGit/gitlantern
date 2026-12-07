import type { SwitchTarget } from '../../shared/git-actions'
import type { Commit } from '../../shared/history-types'
import type { RowMenuItem } from './components/RowMenu'
import { switchToCommitPreview } from './commit-previews'

export interface CommitMenuActions {
    // The commit HEAD points to; null in a repository without commits.
    headHash: string | null
    switchTo(target: SwitchTarget): void
    createBranch(commitHash: string): void
    createTag(commitHash: string): void
    copyText(text: string): void
}

function commitMessageOf(commit: Commit): string {
    return commit.body === '' ? commit.subject : `${commit.subject}\n\n${commit.body}`
}

// Groups with no items are left out, and the first item of each later group starts a new group.
function withGroupBreaks(groups: RowMenuItem[][]): RowMenuItem[] {
    return groups
        .filter((group) => group.length > 0)
        .flatMap((group, index) =>
            group.map((item, itemIndex) =>
                index > 0 && itemIndex === 0 ? { ...item, startsGroup: true } : item
            )
        )
}

export function commitMenuItems(commit: Commit, actions: CommitMenuActions): RowMenuItem[] {
    const isHead = commit.hash === actions.headHash
    return withGroupBreaks([
        [
            {
                label: 'Switch to this commit',
                preview: switchToCommitPreview(commit.hash),
                disabled: isHead,
                onSelect: () => actions.switchTo({ name: commit.hash, isRemote: false, isCommit: true })
            },
            {
                label: 'Create branch here…',
                preview: null,
                onSelect: () => actions.createBranch(commit.hash)
            },
            { label: 'Create tag…', preview: null, onSelect: () => actions.createTag(commit.hash) }
        ],
        [
            { label: 'Copy hash', preview: null, onSelect: () => actions.copyText(commit.hash) },
            {
                label: 'Copy message',
                preview: null,
                onSelect: () => actions.copyText(commitMessageOf(commit))
            }
        ]
    ])
}
