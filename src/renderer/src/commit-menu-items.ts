import {
    ArrowRightLeft,
    Cherry,
    Combine,
    Copy,
    FoldVertical,
    GitBranchPlus,
    ListOrdered,
    MessageSquareText,
    Pencil,
    RotateCcw,
    SquarePen,
    Tag,
    TimerReset,
    Trash2,
    Undo2,
    Wrench
} from 'lucide-react'
import type { CommitMessage } from '../../shared/commit-message'
import type { CommitReplay, SwitchTarget } from '../../shared/git-actions'
import type { Commit } from '../../shared/history-types'
import { shortHashOf } from '../../shared/short-hash'
import type { FixupTarget } from './commit-form-request'
import type { RewriteActions } from './rewrite-actions'
import type { PopupMenuItem } from './popup-menu-item'
import { DROP_EXPLANATION, REBASE_EXPLANATION, REWORD_EXPLANATION, SQUASH_EXPLANATION } from './rewrite-text'
import { commitReplayPreview, softResetLastCommitPreview, switchToCommitPreview } from './commit-previews'

export interface CommitMenuActions {
    // The commit HEAD points to; null in a repository without commits.
    headHash: string | null
    switchTo(target: SwitchTarget): void
    createBranch(commitHash: string): void
    reset(commitHash: string): void
    amend(): void
    softResetLastCommit(): void
    replay(replay: CommitReplay, commitHash: string): void
    createTag(commitHash: string): void
    copyText(text: string, copiedWhat?: string): void
    // Fills the commit form with a commit's message; name says whose, such as "the message of a1b2c3d".
    useMessage(message: CommitMessage, name: string): void
    // Opens the commit form to make a fixup or squash commit for target.
    startFixup(target: FixupTarget): void
    rewrite: RewriteActions
    // Opens the rebase list with `commitHash` as its oldest row.
    interactiveRebase(commitHash: string): void
}

function commitMessageOf(commit: Commit): string {
    return commit.body === '' ? commit.subject : `${commit.subject}\n\n${commit.body}`
}

// Groups with no items are left out, and the first item of each later group starts a new group.
function withGroupBreaks(groups: PopupMenuItem[][]): PopupMenuItem[] {
    return groups
        .filter((group) => group.length > 0)
        .flatMap((group, index) =>
            group.map((item, itemIndex) =>
                index > 0 && itemIndex === 0 ? { ...item, startsGroup: true } : item
            )
        )
}

export type CommitItemName =
    | 'amend'
    | 'softReset'
    | 'switchTo'
    | 'createBranch'
    | 'createTag'
    | 'cherryPick'
    | 'revert'
    | 'fixup'
    | 'squashCommit'
    | 'reword'
    | 'squash'
    | 'drop'
    | 'interactiveRebase'
    | 'reset'
    | 'copyHash'
    | 'copyMessage'
    | 'useMessage'

/** The items of a commit's menu by name, for showing one of them elsewhere. */
export function commitItems(
    commit: Commit,
    actions: CommitMenuActions
): Record<CommitItemName, PopupMenuItem> {
    const isHead = commit.hash === actions.headHash
    // Replaying a merge needs the parent to compare with, which the menu doesn't offer.
    const isMerge = commit.parentHashes.length > 1
    const rewordBlockedReason = actions.rewrite.blockedReason('reword', commit.hash)
    const squashBlockedReason = actions.rewrite.blockedReason('squash', commit.hash)
    const dropBlockedReason = actions.rewrite.blockedReason('drop', commit.hash)
    const rebaseBlockedReason = actions.rewrite.blockedReason('rebase', commit.hash)
    return {
        amend: { label: 'Amend…', icon: SquarePen, preview: null, onSelect: actions.amend },
        softReset: {
            label: 'Soft reset last commit',
            icon: Undo2,
            preview: softResetLastCommitPreview(),
            // The first commit has no commit before it to go back to.
            disabled: commit.parentHashes.length === 0,
            onSelect: actions.softResetLastCommit
        },
        switchTo: {
            label: 'Switch to this commit',
            icon: ArrowRightLeft,
            preview: switchToCommitPreview(commit.hash),
            disabled: isHead,
            onSelect: () => actions.switchTo({ name: commit.hash, isRemote: false, isCommit: true })
        },
        createBranch: {
            label: 'Create branch here…',
            icon: GitBranchPlus,
            preview: null,
            onSelect: () => actions.createBranch(commit.hash)
        },
        createTag: {
            label: 'Create tag…',
            icon: Tag,
            preview: null,
            onSelect: () => actions.createTag(commit.hash)
        },
        cherryPick: {
            label: 'Cherry-pick',
            icon: Cherry,
            preview: commitReplayPreview('cherry-pick', commit.hash),
            disabled: isHead || isMerge,
            onSelect: () => actions.replay('cherry-pick', commit.hash)
        },
        revert: {
            label: 'Revert',
            icon: RotateCcw,
            preview: commitReplayPreview('revert', commit.hash),
            disabled: isMerge,
            onSelect: () => actions.replay('revert', commit.hash)
        },
        fixup: {
            label: `Fixup commit for ${shortHashOf(commit.hash)}…`,
            icon: Wrench,
            preview: null,
            onSelect: () =>
                actions.startFixup({ kind: 'fixup', commitHash: commit.hash, subject: commit.subject })
        },
        squashCommit: {
            label: `Squash commit for ${shortHashOf(commit.hash)}…`,
            icon: Combine,
            preview: null,
            onSelect: () =>
                actions.startFixup({ kind: 'squash', commitHash: commit.hash, subject: commit.subject })
        },
        reword: {
            label: 'Reword…',
            icon: Pencil,
            preview: null,
            disabled: rewordBlockedReason !== null,
            tooltip: rewordBlockedReason ?? REWORD_EXPLANATION,
            onSelect: () => actions.rewrite.open('reword', commit.hash)
        },
        squash: {
            label: 'Squash into previous commit…',
            icon: FoldVertical,
            preview: null,
            disabled: squashBlockedReason !== null,
            tooltip: squashBlockedReason ?? SQUASH_EXPLANATION,
            onSelect: () => actions.rewrite.open('squash', commit.hash)
        },
        drop: {
            label: 'Drop…',
            icon: Trash2,
            preview: null,
            disabled: dropBlockedReason !== null,
            tooltip: dropBlockedReason ?? DROP_EXPLANATION,
            onSelect: () => actions.rewrite.open('drop', commit.hash)
        },
        interactiveRebase: {
            label: 'Interactive rebase from here…',
            icon: ListOrdered,
            preview: null,
            disabled: rebaseBlockedReason !== null,
            tooltip: rebaseBlockedReason ?? REBASE_EXPLANATION,
            onSelect: () => actions.interactiveRebase(commit.hash)
        },
        reset: {
            label: 'Reset branch to here…',
            icon: TimerReset,
            preview: null,
            disabled: isHead,
            onSelect: () => actions.reset(commit.hash)
        },
        copyHash: {
            label: 'Copy hash',
            icon: Copy,
            preview: null,
            onSelect: () => actions.copyText(commit.hash)
        },
        copyMessage: {
            label: 'Copy message',
            icon: Copy,
            preview: null,
            onSelect: () =>
                actions.copyText(commitMessageOf(commit), `the message of ${shortHashOf(commit.hash)}`)
        },
        useMessage: {
            label: 'Use this message',
            icon: MessageSquareText,
            preview: null,
            onSelect: () =>
                actions.useMessage(
                    { summary: commit.subject, description: commit.body },
                    `the message of ${shortHashOf(commit.hash)}`
                )
        }
    }
}

export function commitMenuItems(commit: Commit, actions: CommitMenuActions): PopupMenuItem[] {
    const items = commitItems(commit, actions)
    return withGroupBreaks([
        // Amending and soft reset are for the commit HEAD points to.
        commit.hash === actions.headHash ? [items.amend, items.softReset] : [],
        [items.switchTo, items.createBranch, items.createTag],
        [items.cherryPick, items.revert, items.fixup, items.squashCommit],
        [items.reword, items.squash, items.drop, items.interactiveRebase],
        [items.reset],
        [items.copyHash, items.copyMessage, items.useMessage]
    ])
}
