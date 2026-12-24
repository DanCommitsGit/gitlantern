import type { Commit } from '../../../shared/history-types'
import { currentBranchLabel } from '../branch-join-text'
import { commitItems, type CommitItemName, type CommitMenuActions } from '../commit-menu-items'
import type { PopupMenuItem } from '../popup-menu-item'
import type { RewriteKind } from '../../../shared/rewrite-blocks'
import { menuItemChoice } from './menu-item-choice'
import type { SearchAction } from './search-action'
import type { CommandRecord } from '../../../shared/command-record'

const HEADING = 'Commit'

export interface CommitSearchState {
    actions: CommitMenuActions
    branchName: string | null
    lockReason: string | null
    showCommit(commitHash: string): void
    onRecord(record: CommandRecord): void
}

interface CommitStep {
    id: string
    // `match` is empty, or says which commits the picker starts with, such as ' matching "login"'.
    label(match: string, state: CommitSearchState): string
    placeholder(state: CommitSearchState): string
    explanation: string
    searchWords?: readonly string[]
    // Words that, followed by part of a message or hash, start the picker searched for that part.
    commands?: readonly string[]
    // Whether the step is greyed out while nothing may change the repository.
    isLockable?: boolean
    rewriteKind?: RewriteKind
    item(commit: Commit, state: CommitSearchState): PopupMenuItem
}

const menuItem =
    (name: CommitItemName) =>
    (commit: Commit, state: CommitSearchState): PopupMenuItem =>
        commitItems(commit, state.actions)[name]

const branchOf = (state: CommitSearchState): string => currentBranchLabel(state.branchName)

const STEPS: readonly CommitStep[] = [
    {
        id: 'switch-to-commit',
        label: (match) => `Switch to a commit${match}…`,
        placeholder: () => 'Commit to switch to',
        explanation: 'Changes your files to match a commit, with no branch checked out',
        searchWords: ['git switch --detach', 'git checkout --detach'],
        commands: ['switch', 'checkout', 'switch --detach', 'checkout --detach'],
        isLockable: true,
        item: menuItem('switchTo')
    },
    {
        id: 'branch-from-commit',
        label: (match) => `Create branch from a commit${match}…`,
        placeholder: () => 'Commit to start the branch at',
        explanation: 'Creates a branch that starts at a commit',
        item: menuItem('createBranch')
    },
    {
        id: 'tag-commit',
        label: (match) => `Create a tag on a commit${match}…`,
        placeholder: () => 'Commit to tag',
        explanation: 'Names a commit, such as for a release',
        item: menuItem('createTag')
    },
    {
        id: 'cherry-pick',
        label: (match) => `Cherry-pick a commit${match}…`,
        placeholder: () => 'Commit to cherry-pick',
        explanation: 'Copies the changes of a commit onto this branch',
        searchWords: ['git cherry-pick'],
        commands: ['cherry-pick'],
        isLockable: true,
        item: menuItem('cherryPick')
    },
    {
        id: 'revert',
        label: (match) => `Revert a commit${match}…`,
        placeholder: () => 'Commit to revert',
        explanation: 'Makes a new commit that undoes an older commit',
        searchWords: ['git revert'],
        commands: ['revert'],
        isLockable: true,
        item: menuItem('revert')
    },
    {
        id: 'reword',
        label: (match) => `Reword a commit${match}…`,
        placeholder: () => 'Commit to reword',
        explanation: "Changes a commit's message",
        commands: ['reword'],
        rewriteKind: 'reword',
        item: menuItem('reword')
    },
    {
        id: 'squash-commit',
        label: (match) => `Squash a commit${match} into the previous one…`,
        placeholder: () => 'Commit to squash into the previous one',
        explanation: 'Combines a commit with the one before it',
        commands: ['squash'],
        rewriteKind: 'squash',
        item: menuItem('squash')
    },
    {
        id: 'drop-commit',
        label: (match) => `Drop a commit${match}…`,
        placeholder: () => 'Commit to drop',
        explanation: 'Removes a commit and its changes from the branch',
        searchWords: ['delete commit'],
        commands: ['drop'],
        rewriteKind: 'drop',
        item: menuItem('drop')
    },
    {
        id: 'rebase-from-commit',
        label: (match) => `Interactive rebase from a commit${match}…`,
        placeholder: () => 'Oldest commit to rebase',
        explanation: 'Reorders, rewords, combines or drops commits',
        searchWords: ['git rebase -i', 'git rebase --interactive'],
        commands: ['rebase -i', 'rebase --interactive'],
        rewriteKind: 'rebase',
        item: menuItem('interactiveRebase')
    },
    {
        id: 'fixup-commit',
        label: (match) => (match === '' ? 'Fixup commit for…' : `Fixup commit for a commit${match}…`),
        placeholder: () => 'Commit to fix',
        explanation: 'Commits a fix that a later rebase folds into an older commit',
        searchWords: ['git commit --fixup'],
        commands: ['fixup', 'commit --fixup'],
        item: menuItem('fixup')
    },
    {
        id: 'reset-to-commit',
        label: (match, state) => `Reset ${branchOf(state)} to a commit${match}…`,
        placeholder: (state) => `Commit to reset ${branchOf(state)} to`,
        explanation: 'Moves the branch to a commit, after asking what to keep',
        searchWords: [
            'git reset',
            'git reset --soft <commit>',
            'git reset --mixed <commit>',
            'git reset --hard <commit>'
        ],
        commands: ['reset'],
        item: menuItem('reset')
    },
    {
        id: 'copy-commit-hash',
        label: (match) => (match === '' ? "Copy a commit's hash…" : `Copy the hash of a commit${match}…`),
        placeholder: () => 'Commit whose hash to copy',
        explanation: 'Copies the full hash of a commit',
        commands: ['copy hash'],
        item: menuItem('copyHash')
    },
    {
        id: 'show-commit',
        label: (match) => `Show a commit${match}…`,
        placeholder: () => 'Commit to show',
        explanation: 'Selects a commit in History',
        searchWords: ['git show'],
        commands: ['show'],
        item: (commit, state) => ({
            label: 'Show',
            preview: null,
            onSelect: () => state.showCommit(commit.hash)
        })
    }
]

/**
 * The rows that act on a commit picked by searching. `latestState` is read when a commit's row is built, so the row
 * follows HEAD and the answers about what can be rewritten.
 */
export function commitSearchActions(
    state: CommitSearchState,
    latestState: () => CommitSearchState = () => state
): SearchAction[] {
    return STEPS.map((step) => {
        const lockNote = step.isLockable ? state.lockReason : null
        return {
            id: step.id,
            label: step.label('', state),
            heading: HEADING,
            preview: null,
            explanation: step.explanation,
            searchWords: step.searchWords,
            disabled: lockNote !== null,
            note: lockNote ?? undefined,
            choicePlaceholder: step.placeholder(state),
            commitPicker: {
                commands: step.commands ?? [],
                matchingLabel: (words) => step.label(` matching "${words}"`, state),
                onRecord: state.onRecord,
                highlight(commit) {
                    if (step.rewriteKind)
                        latestState().actions.rewrite.readBlock(step.rewriteKind, commit.hash)
                },
                rowFor(commit) {
                    const current = latestState()
                    const item = step.item(commit, current)
                    const details = {
                        id: `${step.id}:${commit.hash}`,
                        label: commit.subject,
                        directLabel: commit.subject,
                        names: [],
                        heading: '',
                        explanation: item.tooltip ?? step.explanation
                    }
                    const choice = menuItemChoice(item, details, current.lockReason)
                    return {
                        ...choice,
                        note: choice.note ?? (item.disabled ? item.tooltip : undefined),
                        commit
                    }
                }
            }
        }
    })
}
