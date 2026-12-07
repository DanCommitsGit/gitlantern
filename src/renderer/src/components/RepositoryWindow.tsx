import { ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type { Identity, OpenedRepository } from '../../../shared/gitlantern-api'
import { tagRemoteOf } from '../../../shared/remote-choice'
import { SetCommandPreviewContext, type CommandPreview } from '../command-preview'
import { useSettings } from '../settings/settings-context'
import type { CommitFormRequest } from '../commit-form-request'
import { useCommitActions } from '../use-commit-actions'
import { useBranchSwitching } from '../use-branch-switching'
import { useRepositoryState } from '../use-repository-state'
import { useTagActions } from '../use-tag-actions'
import { BranchSwitcher, type SwitcherPlacement } from './BranchSwitcher'
import { ChangesView } from './ChangesView'
import { CreateBranchDialog } from './CreateBranchDialog'
import { CreateTagDialog } from './CreateTagDialog'
import { DeleteTagDialog } from './DeleteTagDialog'
import { CommandStrip } from './CommandStrip'
import { HistoryView, type CommitToShow } from './HistoryView'
import { NotificationBanner } from './NotificationBanner'
import { OverwrittenChangesDialog } from './OverwrittenChangesDialog'
import { RepositorySidebar } from './RepositorySidebar'
import { SoftResetPushedDialog } from './SoftResetPushedDialog'
import { StoppedReplayDialog } from './StoppedReplayDialog'
import { ResetBranchDialog } from './ResetBranchDialog'
import { SyncButtons } from './SyncButtons'
import { TagList } from './TagList'
import { TitleBar } from './TitleBar'

const VIEWS = ['changes', 'history'] as const

type View = (typeof VIEWS)[number]

const VIEW_LABELS: Record<View, string> = { changes: 'Changes', history: 'History' }

// The view sits after the repository sidebar, a pane, so it takes over the border `.pane + .pane` would draw.
function viewClassName(isShown: boolean): string {
    return isShown ? 'flex min-w-0 flex-1 border-l border-line' : 'hidden'
}

interface RepositoryWindowProps {
    repository: OpenedRepository
    records: CommandRecord[]
    onRecord(record: CommandRecord): void
    onClose(): void
}

export function RepositoryWindow({
    repository,
    records,
    onRecord,
    onClose
}: RepositoryWindowProps): React.JSX.Element {
    const [preview, setPreview] = useState<CommandPreview | null>(null)
    const [identity, setIdentity] = useState<Identity>(repository.identity)
    const state = useRepositoryState(onRecord)
    const [view, setView] = useState<View>('changes')
    // History reads the log only once it has been opened.
    const [hasOpenedHistory, setHasOpenedHistory] = useState(false)
    const { status } = state
    const branchSwitching = useBranchSwitching(state.runCommand, onRecord)
    const tagActions = useTagActions(state.runCommand, onRecord)
    const [commitFormRequest, setCommitFormRequest] = useState<CommitFormRequest | null>(null)
    const commitActions = useCommitActions(state.runCommand, (summary, description) => {
        setCommitFormRequest({ kind: 'message', summary, description })
        showView('changes')
    })
    const [commitToShow, setCommitToShow] = useState<CommitToShow | null>(null)
    const tagRemote = status && tagRemoteOf(status)
    const [switcherPlacement, setSwitcherPlacement] = useState<SwitcherPlacement | null>(null)
    const titleBarRef = useRef<HTMLElement>(null)
    const { commandBar } = useSettings().settings

    useEffect(() => {
        const usesCommandKey = window.api.platform === 'darwin'
        function openSwitcherOnShortcut(event: KeyboardEvent): void {
            const hasModifier = usesCommandKey
                ? event.metaKey && !event.ctrlKey
                : event.ctrlKey && !event.metaKey
            if (!hasModifier || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'b') return
            event.preventDefault()
            setSwitcherPlacement({ anchor: titleBarRef.current, align: 'center' })
        }
        window.addEventListener('keydown', openSwitcherOnShortcut)
        return () => window.removeEventListener('keydown', openSwitcherOnShortcut)
    }, [])

    function showView(viewName: View): void {
        setView(viewName)
        if (viewName === 'history') setHasOpenedHistory(true)
    }

    function showCommit(commitHash: string): void {
        showView('history')
        setCommitToShow({ hash: commitHash })
    }

    async function saveIdentity(name: string, email: string): Promise<void> {
        try {
            const saved = await window.api.saveIdentity(name, email)
            saved.records.forEach(onRecord)
            setIdentity(saved.identity)
        } catch (error) {
            state.reportError(error)
        }
    }

    return (
        <SetCommandPreviewContext value={setPreview}>
            <div className="window">
                <TitleBar
                    ref={titleBarRef}
                    actions={
                        status && (
                            <SyncButtons
                                status={status}
                                branches={state.branches}
                                runCommand={state.runCommand}
                            />
                        )
                    }
                >
                    <button className="button button-quiet" type="button" onClick={onClose}>
                        {repository.name}
                        <ChevronDown className="size-4 flex-none" />
                    </button>
                    <nav className="flex gap-1" aria-label="Views">
                        {VIEWS.map((viewName) => (
                            <button
                                key={viewName}
                                className="min-h-7.5 cursor-pointer rounded-md px-3 font-medium text-ink-2 aria-[current=page]:bg-selected aria-[current=page]:font-semibold aria-[current=page]:text-ink"
                                type="button"
                                aria-current={viewName === view ? 'page' : undefined}
                                onClick={() => showView(viewName)}
                            >
                                {VIEW_LABELS[viewName]}
                            </button>
                        ))}
                    </nav>
                </TitleBar>
                <NotificationBanner />
                {status && (
                    <div className="flex min-h-0 flex-1">
                        <RepositorySidebar
                            branches={state.branches}
                            currentBranchName={status.branchName}
                            initialCollapsedBranchGroups={repository.collapsedBranchGroups}
                            isSwitching={branchSwitching.isRunning}
                            onSwitch={branchSwitching.switchTo}
                            onNewBranch={(button) => setSwitcherPlacement({ anchor: button, align: 'start' })}
                            tagList={
                                <TagList
                                    tags={state.tags}
                                    remote={tagRemote}
                                    initialIsCollapsed={repository.isTagListCollapsed}
                                    canCreate={status.headHash !== null}
                                    isRunning={tagActions.isRunning}
                                    onNewTag={() =>
                                        status.headHash && tagActions.openCreateTag(status.headHash)
                                    }
                                    onShowCommit={showCommit}
                                    onPush={tagActions.pushTag}
                                    onDelete={tagActions.openDeleteTag}
                                />
                            }
                        />
                        {/* Both views stay mounted, so a half-written commit message survives a look at History. */}
                        <div className={viewClassName(view === 'changes')}>
                            <ChangesView
                                status={status}
                                state={state}
                                identity={identity}
                                commitFormRequest={commitFormRequest}
                                onSaveIdentity={(name, email) => void saveIdentity(name, email)}
                            />
                        </div>
                        {hasOpenedHistory && (
                            <div className={viewClassName(view === 'history')}>
                                <HistoryView
                                    isShown={view === 'history'}
                                    hasCommits={status.hasCommits}
                                    refreshCount={state.refreshCount}
                                    commitToShow={commitToShow}
                                    onRecord={onRecord}
                                    commitActions={{
                                        headHash: status.headHash,
                                        switchTo: branchSwitching.switchTo,
                                        createBranch: commitActions.openCreateBranch,
                                        replay: commitActions.replay,
                                        reset: commitActions.openReset,
                                        amend: () => {
                                            setCommitFormRequest({ kind: 'amend' })
                                            showView('changes')
                                        },
                                        softResetLastCommit: commitActions.softResetLastCommit,
                                        createTag: tagActions.openCreateTag,
                                        copyText: (text) => window.api.copyText(text).catch(state.reportError)
                                    }}
                                />
                            </div>
                        )}
                    </div>
                )}
                {status && (
                    <BranchSwitcher
                        placement={switcherPlacement}
                        branches={state.branches}
                        currentBranchName={status.branchName}
                        onClose={() => setSwitcherPlacement(null)}
                        onSwitch={branchSwitching.switchTo}
                        onCreate={branchSwitching.createBranch}
                    />
                )}
                {status && branchSwitching.blockedSwitch && (
                    <OverwrittenChangesDialog
                        blockedSwitch={branchSwitching.blockedSwitch}
                        status={status}
                        onStashAndSwitch={branchSwitching.stashAndSwitch}
                        onStay={branchSwitching.stayOnBranch}
                    />
                )}
                {status && commitActions.resetCommitHash !== null && (
                    <ResetBranchDialog
                        commitHash={commitActions.resetCommitHash}
                        branchName={status.branchName}
                        status={status}
                        onReset={commitActions.reset}
                        onCancel={commitActions.closeReset}
                    />
                )}
                {commitActions.pushedCommitToUndo?.pushedTo != null && (
                    <SoftResetPushedDialog
                        lastCommit={{
                            ...commitActions.pushedCommitToUndo,
                            pushedTo: commitActions.pushedCommitToUndo.pushedTo
                        }}
                        onSoftReset={commitActions.confirmSoftReset}
                        onCancel={commitActions.closeSoftReset}
                    />
                )}
                {commitActions.stoppedReplay !== null && (
                    <StoppedReplayDialog
                        stoppedReplay={commitActions.stoppedReplay}
                        onAbort={commitActions.abortReplay}
                        onGoToChanges={() => {
                            commitActions.closeStoppedReplay()
                            showView('changes')
                        }}
                    />
                )}
                {commitActions.createBranchCommitHash !== null && (
                    <CreateBranchDialog
                        commitHash={commitActions.createBranchCommitHash}
                        branches={state.branches}
                        onCreate={commitActions.createBranch}
                        onCancel={commitActions.closeCreateBranch}
                    />
                )}
                {tagActions.createTagCommitHash !== null && (
                    <CreateTagDialog
                        commitHash={tagActions.createTagCommitHash}
                        tags={state.tags}
                        identity={identity}
                        onCreate={tagActions.createTag}
                        onCancel={tagActions.closeDialog}
                    />
                )}
                {tagActions.tagToDelete !== null && (
                    <DeleteTagDialog
                        tag={tagActions.tagToDelete}
                        remote={tagRemote}
                        onDelete={(alsoFromRemote) =>
                            tagActions.tagToDelete &&
                            tagActions.deleteTag(tagActions.tagToDelete.name, alsoFromRemote)
                        }
                        onCancel={tagActions.closeDialog}
                    />
                )}
                {commandBar && <CommandStrip preview={preview} records={records} />}
            </div>
        </SetCommandPreviewContext>
    )
}
