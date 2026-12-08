import { useMemo, useState } from 'react'
import type { PatchRequest } from '../../../shared/git-actions'
import type { Identity } from '../../../shared/gitlantern-api'
import type { FileChange, RepositoryStatus } from '../../../shared/repository-types'
import { pathLabelOf } from '../changed-files'
import type { CommitFormRequest } from '../commit-form-request'
import { patchOperationsOf } from '../selected-change'
import { useSettings } from '../settings/settings-context'
import type { RepositoryState } from '../use-repository-state'
import { CommitForm } from './CommitForm'
import { DiffMessage } from './DiffMessage'
import type { HunkActions } from './DiffHunks'
import { DiffView } from './DiffView'
import { FileChecklist } from './FileChecklist'
import { FileLists } from './FileLists'
import { IdentityForm } from './IdentityForm'
import { RestoreDialog } from './RestoreDialog'
import { RestorePatchDialog } from './RestorePatchDialog'

interface ChangesViewProps {
    status: RepositoryStatus
    state: RepositoryState
    identity: Identity
    commitFormRequest: CommitFormRequest | null
    onSaveIdentity(name: string, email: string): void
}

export function ChangesView({
    status,
    state,
    identity,
    commitFormRequest,
    onSaveIdentity
}: ChangesViewProps): React.JSX.Element {
    const FileList = useSettings().settings.fileListStyle === 'checkboxes' ? FileChecklist : FileLists
    const { selected } = state
    // The files the Restore dialog is open for, or null when it's closed.
    const [changesToRestore, setChangesToRestore] = useState<FileChange[] | null>(null)
    // The hunk or lines RestorePatchDialog is open for, or null when it's closed.
    const [patchToRestore, setPatchToRestore] = useState<PatchRequest | null>(null)
    const { runCommand } = state

    // Memoized so the diff isn't drawn again when nothing it shows changed.
    const hunkActions = useMemo<HunkActions | null>(() => {
        const operations = selected === null ? [] : patchOperationsOf(selected)
        if (selected === null || operations.length === 0) return null
        return {
            operations,
            onApply: (operation, hunk, pickedLineIndexes) => {
                const request = { change: selected.change, operation, hunk, pickedLineIndexes }
                if (operation === 'restore') setPatchToRestore(request)
                else void runCommand(() => window.api.applyPatch(request))
            }
        }
    }, [selected, runCommand])

    function restore(changes: FileChange[]): void {
        setChangesToRestore(null)
        const paths = changes.map((change) => change.path)
        void state.runCommand(() => window.api.restoreFiles(paths))
    }

    return (
        <>
            <section className="pane w-80 flex-none">
                <FileList
                    status={status}
                    selected={selected}
                    onSelect={state.select}
                    runCommand={(command) => void state.runCommand(command)}
                    onRestore={setChangesToRestore}
                />
                {identity.name === null || identity.email === null ? (
                    <IdentityForm identity={identity} onSave={onSaveIdentity} />
                ) : (
                    <CommitForm
                        branchName={status.branchName}
                        stagedCount={status.staged.length}
                        hasCommits={status.hasCommits}
                        identity={identity}
                        formRequest={commitFormRequest}
                        runCommand={state.runCommand}
                    />
                )}
            </section>
            <DiffView
                title={
                    selected &&
                    `${pathLabelOf(selected.change)}${selected.staged ? ', staged' : ', unstaged'}`
                }
                diff={state.diff}
                onShowLarge={state.showLargeDiff}
                hunkActions={hunkActions}
            >
                {status.hasCommits ? (
                    <DiffMessage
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
            {changesToRestore !== null && (
                <RestoreDialog
                    changes={changesToRestore}
                    onRestore={() => restore(changesToRestore)}
                    onCancel={() => setChangesToRestore(null)}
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
        </>
    )
}
