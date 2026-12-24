import { CircleCheck } from 'lucide-react'
import { useContext, useMemo, useState } from 'react'
import type { PatchRequest } from '../../../shared/git-actions'
import type { Identity } from '../../../shared/gitlantern-api'
import type { FileChange, RepositoryStatus } from '../../../shared/repository-types'
import type { CommitFormRequest } from '../commit-form-request'
import { missingIdentityAction, stagingActions } from '../command-search/changes-actions'
import { useSearchActions } from '../command-search/use-search-actions'
import { restorableChangesOf } from '../changed-files'
import { RepositoryLockContext } from '../repository-lock'
import { conflictSidesOf } from '../conflict-sides'
import { useOpenFileHistory } from '../file-history'
import { changesFileMenuItems } from '../file-menu-items'
import { patchOperationsOf } from '../selected-change'
import { useSettings } from '../settings/settings-context'
import type { CommitMessage } from '../use-amend'
import type { OperationSteps } from '../use-operation-steps'
import { hasUnstagedTrackedChanges } from '../changed-files'
import type { RepositoryState } from '../use-repository-state'
import { StagingContext, useStagingState } from '../use-staging'
import type { StashDialogState } from '../use-stash-actions'
import { CommitForm } from './CommitForm'
import { ConflictList } from './ConflictList'
import { ConflictMarkersDialog } from './ConflictMarkersDialog'
import { ConflictResolver } from './ConflictResolver'
import { DiffMessage } from './DiffMessage'
import type { HunkActions } from './DiffHunks'
import { DiffView } from './DiffView'
import { FileChecklist } from './FileChecklist'
import { FileLists } from './FileLists'
import { IdentityForm } from './IdentityForm'
import { RestoreDialog } from './RestoreDialog'
import { ResizableSplit } from './ResizableSplit'
import { RestorePatchDialog } from './RestorePatchDialog'

interface ChangesViewProps {
    isShown: boolean
    repositoryPath: string
    status: RepositoryStatus
    state: RepositoryState
    identity: Identity
    commitFormRequest: CommitFormRequest | null
    // Shows Changes and passes the request to the commit form.
    onOpenCommitForm(request: CommitFormRequest): void
    commitMessage: CommitMessage
    operationSteps: OperationSteps
    // Why the commit form's button can't move a stopped rebase on, or null.
    stepBlockedReason: string | null
    onStep(): void
    onAmendingChange(isAmending: boolean): void
    onSaveIdentity(name: string, email: string): void
    onCommitMessageChange(message: CommitMessage): void
    onStash(state: StashDialogState): void
    onTypedMessageChange(message: CommitMessage): void
    onMessageRestored(message: CommitMessage): void
}

export function ChangesView({
    isShown,
    repositoryPath,
    status,
    state,
    identity,
    commitFormRequest,
    onOpenCommitForm,
    commitMessage,
    operationSteps,
    stepBlockedReason,
    onStep,
    onAmendingChange,
    onSaveIdentity,
    onCommitMessageChange,
    onStash,
    onTypedMessageChange,
    onMessageRestored
}: ChangesViewProps): React.JSX.Element {
    const FileList = useSettings().settings.fileListStyle === 'checkboxes' ? FileChecklist : FileLists
    const { selected } = state
    // The files the Restore dialog is open for, or null when it's closed.
    const [changesToRestore, setChangesToRestore] = useState<FileChange[] | null>(null)
    const stagingState = useStagingState(state.runCommand)
    const conflicts = status.unstaged.filter((change) => change.status === 'U')
    const sides = conflictSidesOf(status)
    // Conflicted files have their own list, so the file lists leave them out.
    const statusWithoutConflicts = useMemo(
        () => ({ ...status, unstaged: status.unstaged.filter((change) => change.status !== 'U') }),
        [status]
    )
    const isMissingIdentity = identity.name === null || identity.email === null
    useSearchActions([
        ...(isMissingIdentity ? [missingIdentityAction(() => onOpenCommitForm({ kind: 'focus' }))] : []),
        ...stagingActions({
            status: statusWithoutConflicts,
            lockReason: useContext(RepositoryLockContext),
            stageAll: () => stagingState.staging.stageAll(),
            unstageAll: () => void state.runCommand(() => window.api.unstageAll()),
            restoreAll: () => setChangesToRestore(restorableChangesOf(statusWithoutConflicts))
        })
    ])
    // The hunk or lines RestorePatchDialog is open for, or null when it's closed.
    const [patchToRestore, setPatchToRestore] = useState<PatchRequest | null>(null)
    const { runCommand } = state
    const openFileHistory = useOpenFileHistory()

    // Memoized so the diff isn't drawn again when nothing it shows changed.
    const hunkActions = useMemo<HunkActions | null>(() => {
        // A stash needs a commit to start from.
        const operations = (selected === null ? [] : patchOperationsOf(selected)).filter(
            (operation) => status.hasCommits || (operation !== 'stash' && operation !== 'stash-staged')
        )
        if (selected === null || operations.length === 0) return null
        return {
            operations,
            onApply: (operation, hunk, pickedLineIndexes) => {
                const request = { change: selected.change, operation, hunk, pickedLineIndexes }
                if (operation === 'restore') setPatchToRestore(request)
                else void runCommand(() => window.api.applyPatch(request))
            }
        }
    }, [selected, runCommand, status.hasCommits])

    return (
        <StagingContext value={stagingState.staging}>
            <ResizableSplit
                sizeSetting="listWidth"
                separatorLabel="Resize file list"
                className="min-w-0 flex-1"
                first={
                    <section className="pane flex-1">
                        {conflicts.length > 0 && (
                            <ConflictList
                                conflicts={conflicts}
                                selected={selected}
                                sides={sides}
                                onSelect={state.select}
                                runCommand={state.runCommand}
                            />
                        )}
                        <FileList
                            isShown={isShown}
                            status={statusWithoutConflicts}
                            selected={selected}
                            onSelect={state.select}
                            runCommand={(command) => void state.runCommand(command)}
                            onRestore={setChangesToRestore}
                            onStash={status.hasCommits ? onStash : null}
                        />
                        {isMissingIdentity ? (
                            <IdentityForm identity={identity} onSave={onSaveIdentity} />
                        ) : (
                            <CommitForm
                                repositoryPath={repositoryPath}
                                branchName={status.branchName}
                                headHash={status.headHash}
                                stagedCount={status.staged.length}
                                hasUnstagedTrackedChanges={hasUnstagedTrackedChanges(status.unstaged)}
                                hasCommits={status.hasCommits}
                                identity={identity}
                                formRequest={commitFormRequest}
                                onOpenForm={onOpenCommitForm}
                                message={commitMessage}
                                onMessageChange={onCommitMessageChange}
                                operation={status.operation}
                                conflictCount={conflicts.length}
                                steps={operationSteps}
                                stepBlockedReason={stepBlockedReason}
                                onStep={onStep}
                                onAmendingChange={onAmendingChange}
                                onTypedMessageChange={onTypedMessageChange}
                                onMessageRestored={onMessageRestored}
                                runCommand={state.runCommand}
                            />
                        )}
                    </section>
                }
                second={
                    selected && state.diff?.kind === 'conflict' ? (
                        <ConflictResolver
                            path={selected.change.path}
                            conflict={state.diff.conflict}
                            sides={sides}
                            runCommand={state.runCommand}
                            reportError={state.reportError}
                        />
                    ) : (
                        <DiffView
                            file={selected?.change ?? null}
                            staged={selected?.staged}
                            diff={state.diff}
                            onShowLarge={state.showLargeDiff}
                            titleMenuItems={
                                selected === null
                                    ? []
                                    : changesFileMenuItems(
                                          selected.change,
                                          selected.staged || selected.change.status === 'U'
                                              ? null
                                              : () => setChangesToRestore([selected.change]),
                                          status.hasCommits
                                              ? () =>
                                                    onStash({ kind: 'files', paths: [selected.change.path] })
                                              : null,
                                          openFileHistory
                                      )
                            }
                            hunkActions={hunkActions}
                        >
                            {status.hasCommits ? (
                                <DiffMessage
                                    icon={CircleCheck}
                                    title="Nothing to commit"
                                    message="Your files match the last commit. Edit something and it will show up here."
                                />
                            ) : (
                                <DiffMessage
                                    title="No commits yet"
                                    message="This repository is empty. Add a file, stage it and make your first commit."
                                />
                            )}
                        </DiffView>
                    )
                }
            />
            {stagingState.blocked !== null && (
                <ConflictMarkersDialog
                    blocked={stagingState.blocked}
                    onKeepEditing={stagingState.keepEditing}
                />
            )}
            {changesToRestore !== null && (
                <RestoreDialog
                    changes={changesToRestore}
                    runCommand={runCommand}
                    onClose={() => setChangesToRestore(null)}
                />
            )}
            {patchToRestore !== null && (
                <RestorePatchDialog
                    request={patchToRestore}
                    onRestore={() => {
                        setPatchToRestore(null)
                        void runCommand(() => window.api.applyPatch(patchToRestore))
                    }}
                    onCancel={() => setPatchToRestore(null)}
                />
            )}
        </StagingContext>
    )
}
