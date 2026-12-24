import type { RepositoryStatus } from '../../../shared/repository-types'
import { restorableChangesOf } from '../changed-files'
import type { CommitButton } from '../commit-button'
import { softResetLastCommitPreview } from '../commit-previews'
import { stageAllPreview, unstageAllPreview } from '../file-action-previews'
import type { SearchAction } from './search-action'

const HEADING = 'Changes'

interface StagingActionsState {
    // Without the files in conflict, which have their own list.
    status: RepositoryStatus
    lockReason: string | null
    stageAll(): void
    unstageAll(): void
    restoreAll(): void
}

export function stagingActions({
    status,
    lockReason,
    stageAll,
    unstageAll,
    restoreAll
}: StagingActionsState): SearchAction[] {
    const note = lockReason ?? undefined
    const isLocked = lockReason !== null
    return [
        {
            id: 'stage-all',
            label: 'Stage all',
            heading: HEADING,
            preview: stageAllPreview(),
            searchWords: ['stage everything', 'add all', 'git add .', 'git add -A', 'git add --all'],
            disabled: isLocked || status.unstaged.length === 0,
            note,
            onSelect: stageAll
        },
        {
            id: 'unstage-all',
            label: 'Unstage all',
            heading: HEADING,
            preview: unstageAllPreview(status.hasCommits),
            searchWords: ['unstage everything', 'git restore --staged .'],
            disabled: isLocked || status.staged.length === 0,
            note,
            onSelect: unstageAll
        },
        {
            id: 'restore-all',
            label: 'Restore all…',
            heading: HEADING,
            preview: null,
            explanation: 'Throws away the unstaged changes, after asking',
            searchWords: ['discard changes', 'throw away changes', 'git restore .'],
            disabled: isLocked || restorableChangesOf(status).length === 0,
            note,
            onSelect: restoreAll
        }
    ]
}

interface CommitActionsState {
    button: CommitButton
    hasSomethingToCommit: boolean
    conflictCount: number
    isStepRunning: boolean
    stepBlockedReason: string | null
    lockReason: string | null
    // Whether the Amend last commit checkbox is off.
    isAmendDisabled: boolean
    focusSummary(): void
    amend(): void
}

export function commitFormActions({
    button,
    hasSomethingToCommit,
    conflictCount,
    isStepRunning,
    stepBlockedReason,
    lockReason,
    isAmendDisabled,
    focusSummary,
    amend
}: CommitActionsState): SearchAction[] {
    // A missing summary doesn't count, because the row is for writing one.
    const isMissingSomething = button.kind === 'continue' ? conflictCount > 0 : !hasSomethingToCommit
    const blockedReason = stepBlockedReason ?? lockReason
    return [
        {
            id: 'commit',
            label: 'Commit…',
            heading: HEADING,
            preview: button.preview,
            searchWords: ['git commit', 'save changes'],
            disabled: isMissingSomething || isStepRunning || blockedReason !== null,
            note: blockedReason ?? (isMissingSomething ? (button.hint ?? undefined) : undefined),
            onSelect: focusSummary
        },
        {
            id: 'amend',
            label: 'Amend last commit…',
            heading: HEADING,
            preview: null,
            explanation: 'Ticks Amend last commit, so committing replaces the last commit',
            searchWords: ['git commit --amend', 'edit last commit'],
            disabled: isAmendDisabled,
            onSelect: amend
        }
    ]
}

// The Commit… row while the form asks for a name and email.
export function missingIdentityAction(showChanges: () => void): SearchAction {
    return {
        id: 'commit',
        label: 'Commit…',
        heading: HEADING,
        preview: null,
        explanation: 'Asks for your name and email, which a commit needs',
        searchWords: ['git commit', 'save changes'],
        onSelect: showChanges
    }
}

export function softResetAction(
    hasParent: boolean,
    lockReason: string | null,
    softReset: () => void
): SearchAction {
    return {
        id: 'soft-reset',
        label: 'Soft reset last commit',
        heading: HEADING,
        preview: softResetLastCommitPreview(),
        searchWords: ['git reset --soft HEAD~1', 'undo commit', 'uncommit'],
        // A repository's first commit has no commit before it to go back to.
        disabled: !hasParent || lockReason !== null,
        note: lockReason ?? undefined,
        onSelect: softReset
    }
}
