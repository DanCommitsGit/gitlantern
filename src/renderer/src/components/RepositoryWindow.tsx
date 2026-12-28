import type { MenuCommand } from '../../../shared/app-menus'
import { BookMarked, ChevronDown, FilePen, GitBranch, History } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import { branchFromStashAction, stashNameOf, type SwitchTarget } from '../../../shared/git-actions'
import type { Identity, OpenedRepository, OpenResult } from '../../../shared/gitlantern-api'
import { tagRemoteOf } from '../../../shared/remote-choice'
import type { Stash } from '../../../shared/repository-types'
import {
    DISCARD_REBASE_QUESTION,
    DISCARD_REMAINING_QUESTION,
    type RebaseListFrom
} from '../../../shared/rebase-list'
import { abortPreview } from '../branch-join-previews'
import { currentBranchLabel, joinTitle } from '../branch-join-text'
import type { BranchMenu } from '../branch-menu-items'
import type { SwitcherPurpose } from '../branch-switcher-items'
import { copyText } from '../clipboard'
import { SetCommandPreviewContext, type CommandPreview } from '../command-preview'
import { OpenFileHistoryContext, type FileHistoryRequest } from '../file-history'
import type { CommitFormRequest } from '../commit-form-request'
import { softResetAction } from '../command-search/changes-actions'
import { useBranchSearchActions } from '../command-search/use-branch-search-actions'
import { useCommitSearchActions } from '../command-search/use-commit-search-actions'
import { useRemoteSearchActions } from '../command-search/use-remote-search-actions'
import { useSearchActions } from '../command-search/use-search-actions'
import { useStashSearchActions } from '../command-search/use-stash-search-actions'
import { useTagSearchActions } from '../command-search/use-tag-search-actions'
import type { CommitMenuActions } from '../commit-menu-items'
import { abortReplayPreview } from '../commit-previews'
import { replayTitle } from '../operation-text'
import { shortHashOf } from '../../../shared/short-hash'
import { useSettings } from '../settings/settings-context'
import { LIST_BLOCKS_STEPS_TEXT } from '../remaining-commits-text'
import { useBranchActions } from '../use-branch-actions'
import { useBranchJoining } from '../use-branch-joining'
import { useBranchMenuCommands } from '../use-branch-menu-commands'
import { useCommitActions } from '../use-commit-actions'
import { useBranchSwitching } from '../use-branch-switching'
import { useEditorMenuCommand } from '../use-editor-menu-command'
import { stopKeyOf, useCommitMessage } from '../use-commit-message'
import { countTrackedChanges } from '../changed-files'
import { useCommandOutputDialog } from '../use-command-output-dialog'
import { useTypedCommand } from '../typed-command/use-typed-command'
import { COMMAND_RUNNING_REASON, RepositoryLockContext } from '../repository-lock'
import { editedStoppedMessage } from '../remaining-commits-state'
import type { GitSettingRequest } from '../git-settings/git-setting-request'
import { useOperationSteps } from '../use-operation-steps'
import { useHasHeadParent } from '../use-has-head-parent'
import type { CommandView } from '../../../shared/typed-command/command-view'
import { selectionOfView } from '../typed-command/changes-view'
import { typedLogOf, type TypedLogRequest } from '../typed-log-request'
import { useMenuCommand } from '../use-menu-command'
import { useUndo } from '../use-undo'
import { useRemoteActions } from '../use-remote-actions'
import { useRepositoryStarters } from '../use-repository-starters'
import { useWebPageMenuCommand } from '../use-web-page-menu-command'
import { useRewrite } from '../use-rewrite'
import { useRebaseListPlace } from '../use-rebase-list-place'
import { abortOperation, warnAboutStashConflict } from '../operation-actions'
import { RewriteContext } from '../rewrite-actions'
import { useRepositoryState } from '../use-repository-state'
import { useStashActions } from '../use-stash-actions'
import { useTagActions } from '../use-tag-actions'
import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'
import { BlockedJoinDialog } from './BlockedJoinDialog'
import { BranchDialogs } from './BranchDialogs'
import { BranchInOtherWorktreeDialog } from './BranchInOtherWorktreeDialog'
import { BranchNameDialog } from './BranchNameDialog'
import { BranchSwitcher, type SwitcherPlacement } from './BranchSwitcher'
import { ConfirmDiscardDialog } from './ConfirmDiscardDialog'
import { ChangesView } from './ChangesView'
import { CreateBranchDialog } from './CreateBranchDialog'
import { CreateTagDialog } from './CreateTagDialog'
import { DeleteTagDialog } from './DeleteTagDialog'
import { DropAllStashesDialog } from './DropAllStashesDialog'
import { DropStashDialog } from './DropStashDialog'
import { RestoreStashFileDialog } from './RestoreStashFileDialog'
import { CommandOutputDialog } from './CommandOutputDialog'
import { CommandStrip } from './CommandStrip'
import { HistoryView, type CommitToShow, type ScopeToShow, type StashToShow } from './HistoryView'
import { MergeDialog } from './MergeDialog'
import { NotificationBanner } from './NotificationBanner'
import { BisectBanner } from './BisectBanner'
import { OperationBanner } from './OperationBanner'
import { OverwrittenChangesDialog } from './OverwrittenChangesDialog'
import { RemoteDialog } from './RemoteDialog'
import { RemoteList } from './RemoteList'
import { RemoveRemoteDialog } from './RemoveRemoteDialog'
import { RepositorySidebar } from './RepositorySidebar'
import { ResizableSplit } from './ResizableSplit'
import { RepositorySwitcher } from './RepositorySwitcher'
import { CloneDialog } from './CloneDialog'
import { ResetBranchDialog } from './ResetBranchDialog'
import { RewordDialog } from './RewordDialog'
import { SquashDialog } from './SquashDialog'
import { DropDialog } from './DropDialog'
import { SoftResetPushedDialog } from './SoftResetPushedDialog'
import { StashDialog } from './StashDialog'
import { StashDuringOperationDialog } from './StashDuringOperationDialog'
import { StashList } from './StashList'
import { StoppedCommandDialog } from './StoppedCommandDialog'
import { SyncButtons } from './SyncButtons'
import { TagList } from './TagList'
import { Toasts } from './Toasts'
import { UndoButtons } from './UndoButtons'
import { ShortcutTooltip } from './ShortcutTooltip'
import { TitleBar } from './TitleBar'
import { TypedCommandBanner } from './TypedCommandBanner'

const VIEWS = ['changes', 'history'] as const

type View = (typeof VIEWS)[number]

const VIEW_LABELS: Record<View, string> = { changes: 'Changes', history: 'History' }
const VIEW_ICONS: Record<View, React.JSX.Element> = {
    changes: <FilePen className="size-4" aria-hidden="true" />,
    history: <History className="size-4" aria-hidden="true" />
}

const VIEW_COMMANDS: Record<View, MenuCommand> = { changes: 'showChanges', history: 'showHistory' }

function viewClassName(isShown: boolean): string {
    return isShown ? 'flex min-w-0 flex-1' : 'hidden'
}

interface RepositoryWindowProps {
    repository: OpenedRepository
    records: CommandRecord[]
    onRecord(record: CommandRecord): void
    onClose(): void
    onOpen(folder: string): void
    onCreate(folder: string): void
    onCloned(result: OpenResult, record: CommandRecord): void
}

export function RepositoryWindow({
    repository,
    records,
    onRecord,
    onClose,
    onOpen,
    onCreate,
    onCloned
}: RepositoryWindowProps): React.JSX.Element {
    const [preview, setPreview] = useState<CommandPreview | null>(null)
    const [identity, setIdentity] = useState<Identity>(repository.identity)
    const typedCommand = useTypedCommand(onRecord)
    const state = useRepositoryState(onRecord, typedCommand.hold)
    const [view, setView] = useState<View>('changes')
    // History reads the log only once it has been opened.
    const [hasOpenedHistory, setHasOpenedHistory] = useState(false)
    const { status } = state
    const branchSwitching = useBranchSwitching(state.runCommand, onRecord)
    const rewrite = useRewrite(status)
    const rebaseList = useRebaseListPlace()
    const [commitToSelect, setCommitToSelect] = useState<CommitToShow | null>(null)
    const tagActions = useTagActions(state.runCommand, onRecord)
    const remoteActions = useRemoteActions(state.runCommand, onRecord)
    const branchActions = useBranchActions(state.runCommand, onRecord)
    const [commitFormRequest, setCommitFormRequest] = useState<CommitFormRequest | null>(null)
    const branchJoining = useBranchJoining(state.runCommand, onRecord, (summary, description) => {
        setCommitFormRequest({ kind: 'message', summary, description })
        showView('changes')
    })
    const commitActions = useCommitActions(state.runCommand, (summary, description) => {
        setCommitFormRequest({ kind: 'message', summary, description })
        showView('changes')
    })
    const [commitToShow, setCommitToShow] = useState<CommitToShow | null>(null)
    const [scopeToShow, setScopeToShow] = useState<ScopeToShow | null>(null)
    const [typedLog, setTypedLog] = useState<TypedLogRequest | null>(null)
    const [comparedBranch, setComparedBranch] = useState<SwitchTarget | null>(null)
    const [fileHistory, setFileHistory] = useState<FileHistoryRequest | null>(null)
    const [gitSettingRequest, setGitSettingRequest] = useState<GitSettingRequest>()
    const [isReflogOpen, setIsReflogOpen] = useState(false)
    const stashActions = useStashActions(state.runCommand, onRecord, status)
    const [stashToShow, setStashToShow] = useState<StashToShow | null>(null)
    const tagRemote = status && tagRemoteOf(status)
    const [switcherPlacement, setSwitcherPlacement] = useState<SwitcherPlacement | null>(null)
    const [repositorySwitcherPlacement, setRepositorySwitcherPlacement] = useState<SwitcherPlacement | null>(
        null
    )
    const toolbarRef = useRef<HTMLDivElement>(null)
    const { commandBar, commandOutput: commandOutputSetting } = useSettings().settings
    // The commit form and the banner's Continue both use this message.
    const [commitMessage, setCommitMessage, setTypedCommitMessage] = useCommitMessage(
        status?.operation ?? null,
        repository.commitDraft
    )
    const [isAmending, setIsAmending] = useState(false)
    const stoppedFormMessage = editedStoppedMessage(status?.operation, isAmending, commitMessage)
    const operationSteps = useOperationSteps(state.runCommand, onRecord)
    const commandOutput = useCommandOutputDialog({
        operation: status === null ? undefined : status.operation,
        // The box already shows the output of a typed command.
        showOutput: typedCommand.command && typedCommand.isBoxOpen ? 'when-asked' : commandOutputSetting,
        onLeftChanges: () => showView('changes')
    })
    // The list of a rebase that is running a command has done its job, and History is free again.
    const hasRebaseStarted =
        status?.operation?.running !== undefined && rebaseList.openList?.kind === 'rebase'
    const closeStartedList = useEffectEvent(() => {
        rebaseList.setRunning(false)
        rebaseList.close()
    })
    useEffect(() => {
        if (hasRebaseStarted) closeStartedList()
    }, [hasRebaseStarted])
    const undo = useUndo({
        refreshCount: state.refreshCount,
        isBlocked: status?.operation != null || typedCommand.isChanging,
        offReason: status?.bisect ? 'Undo is off while a bisect runs' : null,
        runCommand: state.runCommand,
        onRecord,
        onCommitUndone(message) {
            if (commitMessage.summary.trim() !== '' || commitMessage.description.trim() !== '') return
            setCommitFormRequest({ kind: 'message', ...message })
            showView('changes')
        },
        onCommitRedone(message) {
            if (
                commitMessage.summary === message.summary &&
                commitMessage.description === message.description
            )
                setCommitFormRequest({ kind: 'message', summary: '', description: '' })
        }
    })

    function showView(viewName: View): void {
        setView(viewName)
        if (viewName === 'history') setHasOpenedHistory(true)
    }

    // Closes the comparison, file history, reflog and typed commits.
    function closeLogReplacements(): void {
        setComparedBranch(null)
        setFileHistory(null)
        setIsReflogOpen(false)
        setTypedLog(null)
    }

    // Showing anything else in History closes the rebase list, after asking when it was changed.
    function showCommit(commitHash: string): void {
        rebaseList.leave(() => {
            showView('history')
            closeLogReplacements()
            setCommitToShow({ hash: commitHash })
        })
    }

    function compareWith(target: SwitchTarget): void {
        rebaseList.leave(() => {
            closeLogReplacements()
            setComparedBranch(target)
            showView('history')
        })
    }

    function openFileHistory(request: FileHistoryRequest): void {
        rebaseList.leave(() => {
            closeLogReplacements()
            setFileHistory(request)
            showView('history')
        })
    }

    function openReflog(): void {
        rebaseList.leave(() => {
            closeLogReplacements()
            setIsReflogOpen(true)
            showView('history')
        })
    }

    /** Opens the view that shows what a typed command asks for. The Clone dialog opens from its own row. */
    function openCommandView(view: CommandView, line: string): void {
        switch (view.kind) {
            case 'history':
            case 'commits':
                rebaseList.leave(() => {
                    showView('history')
                    closeLogReplacements()
                    if (view.kind === 'history') setScopeToShow({ scope: view.scope })
                    else setTypedLog(typedLogOf(view, line))
                })
                break
            case 'file-history':
            case 'blame':
                openFileHistory({
                    path: view.path,
                    commitHash: null,
                    view: view.kind === 'blame' ? 'blame' : 'diff'
                })
                break
            case 'changes': {
                const selection = status && selectionOfView(view, status)
                if (selection) state.select(selection)
                showView('changes')
                break
            }
            case 'reflog':
                openReflog()
                break
            case 'commit':
                showCommit(view.revision)
                break
        }
    }

    // A list takes the log's place, so anything else shown there closes.
    function showListPlace(): void {
        closeLogReplacements()
        showView('history')
    }

    function openRebaseList(from: RebaseListFrom): void {
        rebaseList.open(from)
        showListPlace()
    }

    function openRemainingCommits(): void {
        if (rebaseList.openList?.kind !== 'remaining') rebaseList.openRemaining(view)
        showListPlace()
    }

    function closeRemainingCommits(): void {
        const openList = rebaseList.openList
        if (openList?.kind === 'remaining') rebaseList.leave(() => showView(openList.returnView))
    }

    // Git moving on closes an unchanged list of remaining commits. A changed one blocks the steps instead.
    function closeRemainingForStep(): void {
        if (rebaseList.openList?.kind === 'remaining') rebaseList.close()
    }

    const stepBlockedReason =
        rebaseList.openList?.kind === 'remaining' &&
        rebaseList.isEdited &&
        status?.operation?.kind === 'rebase'
            ? LIST_BLOCKS_STEPS_TEXT
            : null
    const discardQuestion =
        rebaseList.openList?.kind === 'remaining' ? DISCARD_REMAINING_QUESTION : DISCARD_REBASE_QUESTION

    const closeRepository = (): void => rebaseList.leave(onClose)
    const openRepository = (folder: string): void => rebaseList.leave(() => onOpen(folder))
    const createRepository = (folder: string): void => rebaseList.leave(() => onCreate(folder))
    const starters = useRepositoryStarters({
        onOpen: openRepository,
        onCreate: createRepository,
        onCloned: (result, record) => rebaseList.leave(() => onCloned(result, record)),
        onFailure: (error) => raiseNotification('error', errorMessage(error))
    })

    // Once the compared branch is checked out, it would be compared with itself.
    if (comparedBranch !== null && !comparedBranch.isRemote && comparedBranch.name === status?.branchName) {
        setComparedBranch(null)
    }

    function showStash(stash: Stash): void {
        rebaseList.leave(() => {
            showView('history')
            setIsReflogOpen(false)
            setTypedLog(null)
            setStashToShow({ stash })
        })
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

    const branchMenu: BranchMenu | null = status && {
        currentBranchName: status.branchName,
        hasCommits: status.hasCommits,
        isRunning: branchJoining.isRunning,
        isSwitching: branchSwitching.isRunning,
        onMerge: branchJoining.openMerge,
        onSquash: (branchName) => branchJoining.join({ join: 'squash', branchName }),
        onRebase: (branchName) => branchJoining.join({ join: 'rebase', branchName }),
        onCompare: (branchName) => compareWith({ name: branchName, isRemote: false }),
        branches: state.branches,
        remotes: state.remotes,
        onSetUpstream: branchActions.setUpstream,
        onSetPushRemote: branchActions.setPushRemote,
        onOpenGitSetting: (key) => setGitSettingRequest({ key }),
        onSwitch: branchSwitching.switchTo,
        onCreateFrom: (branchName) => branchActions.openDialog({ kind: 'create-from', branchName }),
        onRename: (branchName) => branchActions.openDialog({ kind: 'rename', branchName }),
        onDelete: (branchName) => branchActions.openDialog({ kind: 'delete', branchName })
    }

    const historyActions: CommitMenuActions | null = status && {
        headHash: status.headHash,
        switchTo: branchSwitching.switchTo,
        createBranch: (hash) => commitActions.openCreateBranch(hash),
        replay: commitActions.replay,
        reset: (hash) => commitActions.openReset(hash),
        amend: () => {
            setCommitFormRequest({ kind: 'amend' })
            showView('changes')
        },
        softResetLastCommit: commitActions.softResetLastCommit,
        createTag: tagActions.openCreateTag,
        copyText,
        useMessage: (message, name) => {
            setCommitFormRequest({
                kind: 'message',
                ...message,
                askFirstAs: name
            })
            showView('changes')
        },
        startFixup: (target) => {
            setCommitFormRequest({ kind: 'fixup', target })
            showView('changes')
        },
        rewrite: rewrite.actions,
        interactiveRebase: (commitHash) => openRebaseList({ oldestHash: commitHash })
    }

    const { stashToBranch } = stashActions
    const openBranchList = (purpose: SwitcherPurpose): void =>
        setSwitcherPlacement({ anchor: toolbarRef.current, align: 'center', purpose })
    const openBranchSwitcher = (): void => openBranchList('switch')
    const headHash = status?.headHash ?? null

    useMenuCommand('switchRepository', () =>
        setRepositorySwitcherPlacement({ anchor: toolbarRef.current, align: 'center' })
    )
    useMenuCommand('closeRepository', closeRepository)
    useMenuCommand(
        'interactiveRebase',
        status?.hasCommits && status.operation === null ? () => openRebaseList({ unpushed: true }) : null
    )
    useMenuCommand(
        'openFolder',
        () =>
            void window.api
                .openRepositoryFolder()
                .catch((error: unknown) => raiseNotification('error', errorMessage(error)))
    )
    const canStash = status !== null && status.hasCommits && status.unstaged.length + status.staged.length > 0
    const openNewStash = (): void => stashActions.openNew({ kind: 'files', paths: null })
    const isRunningCommand = status?.operation?.running !== undefined || typedCommand.isChanging
    useBranchMenuCommands({ branchMenu, isRunningCommand, openBranchList })
    useWebPageMenuCommand(status, state.remotes)
    useEditorMenuCommand()
    useMenuCommand('stash', canStash && !stashActions.isRunning && !isRunningCommand ? openNewStash : null)
    const hasHeadParent = useHasHeadParent(status?.headHash ?? null)
    useSearchActions(
        status === null
            ? []
            : [
                  softResetAction(
                      hasHeadParent,
                      isRunningCommand ? COMMAND_RUNNING_REASON : null,
                      commitActions.softResetLastCommit
                  )
              ]
    )

    const searchLockReason = isRunningCommand ? COMMAND_RUNNING_REASON : null
    useCommitSearchActions(
        status?.hasCommits && historyActions
            ? {
                  actions: historyActions,
                  branchName: status.branchName,
                  lockReason: searchLockReason,
                  showCommit,
                  onRecord
              }
            : null
    )
    useBranchSearchActions(
        branchMenu && {
            menu: branchMenu,
            remotes: state.remotes,
            lockReason: searchLockReason,
            compareWith,
            createBranch: branchSwitching.createBranch
        }
    )
    useTagSearchActions(
        status && {
            tags: state.tags,
            remote: tagRemote,
            isRunning: tagActions.isRunning,
            lockReason: searchLockReason,
            showCommit,
            push: tagActions.pushTag,
            openDelete: tagActions.openDeleteTag
        }
    )
    useStashSearchActions(
        status && {
            stashes: state.stashes,
            actions: stashActions,
            lockReason: searchLockReason,
            show: showStash
        }
    )
    useRemoteSearchActions(
        status && {
            remotes: state.remotes,
            actions: remoteActions,
            lockReason: searchLockReason
        }
    )

    useMenuCommand('showChanges', status && (() => showView('changes')))
    useMenuCommand('showHistory', status && (() => showView('history')))
    useMenuCommand('showReflog', status?.hasCommits ? openReflog : null)
    useMenuCommand('switchBranch', branchMenu && openBranchSwitcher)
    useMenuCommand('newBranch', branchMenu && !branchMenu.isSwitching ? openBranchSwitcher : null)
    useMenuCommand(
        'newTag',
        headHash !== null && !tagActions.isRunning && !isRunningCommand
            ? () => tagActions.openCreateTag(headHash)
            : null
    )

    return (
        <SetCommandPreviewContext value={setPreview}>
            <RepositoryLockContext value={isRunningCommand ? COMMAND_RUNNING_REASON : null}>
                <div className="window">
                    <TitleBar
                        runCommand={state.runCommand}
                        gitSettingRequest={gitSettingRequest}
                        typedCommands={{ session: typedCommand, status, openView: openCommandView }}
                    />
                    <div
                        ref={toolbarRef}
                        className="flex min-h-11 flex-none items-center gap-2 border-b border-line bg-canvas px-3"
                    >
                        <ShortcutTooltip command="switchRepository">
                            <button
                                className="button button-quiet"
                                type="button"
                                onClick={(event) =>
                                    setRepositorySwitcherPlacement({
                                        anchor: event.currentTarget,
                                        align: 'start'
                                    })
                                }
                            >
                                <BookMarked className="size-4 flex-none text-ink-2" aria-hidden="true" />
                                <span className="centered-label">{repository.name}</span>
                                <ChevronDown className="size-4 flex-none" />
                            </button>
                        </ShortcutTooltip>
                        {status && (
                            <ShortcutTooltip command="switchBranch">
                                <button
                                    className="button button-quiet min-w-0"
                                    type="button"
                                    onClick={(event) =>
                                        setSwitcherPlacement({ anchor: event.currentTarget, align: 'start' })
                                    }
                                >
                                    <GitBranch className="size-4 flex-none text-ink-2" aria-hidden="true" />
                                    <span className="centered-label">
                                        {currentBranchLabel(status.branchName)}
                                    </span>
                                    <ChevronDown className="size-4 flex-none" />
                                </button>
                            </ShortcutTooltip>
                        )}
                        <span className="h-5 w-px flex-none bg-line-strong" />
                        <nav className="flex gap-1" aria-label="Views">
                            {VIEWS.map((viewName) => (
                                <ShortcutTooltip key={viewName} command={VIEW_COMMANDS[viewName]}>
                                    <button
                                        className="flex min-h-7.5 cursor-pointer items-center gap-1.5 rounded-md px-3 font-medium text-ink-2 active:bg-selected aria-[current=page]:bg-selected aria-[current=page]:font-semibold aria-[current=page]:text-ink"
                                        type="button"
                                        aria-current={viewName === view ? 'page' : undefined}
                                        onClick={() => showView(viewName)}
                                    >
                                        {VIEW_ICONS[viewName]}
                                        <span className="centered-label">{VIEW_LABELS[viewName]}</span>
                                    </button>
                                </ShortcutTooltip>
                            ))}
                        </nav>
                        <span className="min-w-0 flex-1" />
                        {status && (
                            <>
                                <UndoButtons undo={undo} />
                                <span className="h-5 w-px flex-none bg-line-strong" />
                            </>
                        )}
                        {status && (
                            <SyncButtons
                                repositoryPath={repository.path}
                                status={status}
                                branches={state.branches}
                                runCommand={state.runCommand}
                                onRecord={onRecord}
                                onSetPushRemote={branchActions.setPushRemote}
                            />
                        )}
                    </div>
                    <TypedCommandBanner session={typedCommand} />
                    {/* A running typed command's banner takes this one's place. */}
                    {status && !(typedCommand.isChanging && !typedCommand.isBoxOpen) && (
                        <OperationBanner
                            status={status}
                            message={commitMessage}
                            steps={operationSteps}
                            stepBlockedReason={stepBlockedReason}
                            onStep={closeRemainingForStep}
                            onShowRemaining={openRemainingCommits}
                            onShowOutput={commandOutput.open}
                            runCommand={state.runCommand}
                        />
                    )}
                    {status?.bisect && !(typedCommand.isChanging && !typedCommand.isBoxOpen) && (
                        <BisectBanner
                            bisect={status.bisect}
                            runCommand={state.runCommand}
                            onShowCommit={showCommit}
                        />
                    )}
                    <NotificationBanner />
                    {status && branchMenu && historyActions && (
                        <ResizableSplit
                            sizeSetting="sidebarWidth"
                            separatorLabel="Resize sidebar"
                            className="min-h-0 flex-1"
                            first={
                                <RepositorySidebar
                                    branches={state.branches}
                                    initialIsCollapsed={repository.isBranchListCollapsed}
                                    initialCollapsedBranchGroups={repository.collapsedBranchGroups}
                                    branchMenu={branchMenu}
                                    onNewBranch={(button) =>
                                        setSwitcherPlacement({ anchor: button, align: 'start' })
                                    }
                                    remoteList={
                                        <RemoteList
                                            remotes={state.remotes}
                                            initialIsCollapsed={repository.isRemoteListCollapsed}
                                            isRunning={remoteActions.isRunning}
                                            fetchingRemoteName={remoteActions.fetchingRemoteName}
                                            onAdd={remoteActions.openAdd}
                                            onFetch={remoteActions.fetch}
                                            onEdit={remoteActions.openEdit}
                                            onRemove={remoteActions.openRemove}
                                        />
                                    }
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
                                    stashList={
                                        <StashList
                                            stashes={state.stashes}
                                            initialIsCollapsed={repository.isStashListCollapsed}
                                            isRunning={stashActions.isRunning}
                                            canStash={canStash}
                                            onNew={openNewStash}
                                            onShow={showStash}
                                            onApply={stashActions.apply}
                                            onPop={stashActions.pop}
                                            onCreateBranch={stashActions.openBranch}
                                            onDrop={stashActions.openDrop}
                                            onDropAll={stashActions.openDropAll}
                                        />
                                    }
                                />
                            }
                            second={
                                <OpenFileHistoryContext value={openFileHistory}>
                                    <RewriteContext value={rewrite.actions}>
                                        {/* Both views stay mounted, so a half-written commit message survives a look at History. */}
                                        <div className={viewClassName(view === 'changes')}>
                                            <ChangesView
                                                isShown={view === 'changes'}
                                                repositoryPath={repository.path}
                                                status={status}
                                                state={state}
                                                identity={identity}
                                                commitFormRequest={commitFormRequest}
                                                onOpenCommitForm={(request) => {
                                                    setCommitFormRequest(request)
                                                    showView('changes')
                                                }}
                                                onSaveIdentity={(name, email) =>
                                                    void saveIdentity(name, email)
                                                }
                                                commitMessage={commitMessage}
                                                onCommitMessageChange={setCommitMessage}
                                                onStash={stashActions.openNew}
                                                onTypedMessageChange={setTypedCommitMessage}
                                                onMessageRestored={(message) =>
                                                    setCommitFormRequest({ kind: 'message', ...message })
                                                }
                                                operationSteps={operationSteps}
                                                stepBlockedReason={stepBlockedReason}
                                                onStep={closeRemainingForStep}
                                                onAmendingChange={setIsAmending}
                                            />
                                        </div>
                                        {hasOpenedHistory && (
                                            <div className={viewClassName(view === 'history')}>
                                                <HistoryView
                                                    isShown={view === 'history'}
                                                    status={status}
                                                    initialLogScope={repository.logScope}
                                                    refreshCount={state.refreshCount}
                                                    commitToShow={commitToShow}
                                                    scopeToShow={scopeToShow}
                                                    typedLog={typedLog}
                                                    onCloseTypedLog={() => setTypedLog(null)}
                                                    newHashes={rewrite.newHashes}
                                                    stashToShow={stashToShow}
                                                    stashes={state.stashes}
                                                    comparedBranch={comparedBranch}
                                                    fileHistory={fileHistory}
                                                    branchMenu={branchMenu}
                                                    commitActions={historyActions}
                                                    reflogActions={{
                                                        ...historyActions,
                                                        createBranch: (hash) =>
                                                            commitActions.openCreateBranch(hash, true),
                                                        reset: (hash) => commitActions.openReset(hash, true)
                                                    }}
                                                    isReflogOpen={isReflogOpen}
                                                    branches={state.branches}
                                                    tags={state.tags}
                                                    remotes={state.remotes}
                                                    stashActions={stashActions}
                                                    rebaseList={rebaseList}
                                                    onRemainingClose={closeRemainingCommits}
                                                    stoppedFormMessage={stoppedFormMessage}
                                                    onRemainingSaved={(stoppedMessage) => {
                                                        // At a pause, Continue is off while the form's message
                                                        // differs from HEAD's, so only an edited one is replaced.
                                                        const isPaused = status.operation?.pause !== undefined
                                                        if (
                                                            stoppedMessage &&
                                                            (!isPaused || stoppedFormMessage)
                                                        ) {
                                                            setCommitMessage(stoppedMessage)
                                                        }
                                                        const openList = rebaseList.openList
                                                        rebaseList.close()
                                                        if (openList?.kind === 'remaining') {
                                                            showView(openList.returnView)
                                                        }
                                                    }}
                                                    commitToSelect={commitToSelect}
                                                    onRebaseStopped={(result) => {
                                                        rebaseList.close()
                                                        // The banner and the command's output say what happened.
                                                        if (result.isAtCommand) return
                                                        if (result.isAtEdit) {
                                                            showView('changes')
                                                            return
                                                        }
                                                        rewrite.showStopped(
                                                            status.branchName === null
                                                                ? 'Interactive rebase'
                                                                : `Interactive rebase of ${status.branchName}`,
                                                            result
                                                        )
                                                    }}
                                                    onRebaseFinished={(result, selectedHash) => {
                                                        rebaseList.close()
                                                        rewrite.finish(result.newHashes ?? {})
                                                        if (selectedHash !== null) {
                                                            setCommitToSelect({ hash: selectedHash })
                                                        }
                                                    }}
                                                    onOpenReflog={openReflog}
                                                    onCloseReflog={() => setIsReflogOpen(false)}
                                                    onRecord={onRecord}
                                                    runCommand={state.runCommand}
                                                    onOpenChanges={(selection) => {
                                                        if (selection !== null) state.select(selection)
                                                        showView('changes')
                                                    }}
                                                    onCompare={(button) =>
                                                        setSwitcherPlacement({
                                                            anchor: button,
                                                            align: 'start',
                                                            purpose: 'compare'
                                                        })
                                                    }
                                                    onCloseComparison={() => setComparedBranch(null)}
                                                    onCloseFileHistory={() => setFileHistory(null)}
                                                    onShowCommit={showCommit}
                                                />
                                            </div>
                                        )}
                                    </RewriteContext>
                                </OpenFileHistoryContext>
                            }
                        />
                    )}
                    {status && branchMenu && (
                        <BranchSwitcher
                            placement={switcherPlacement}
                            branches={state.branches}
                            currentBranchName={status.branchName}
                            branchMenu={branchMenu}
                            onClose={() => setSwitcherPlacement(null)}
                            onSwitch={branchSwitching.switchTo}
                            onCreate={branchSwitching.createBranch}
                            onCompare={compareWith}
                        />
                    )}
                    <RepositorySwitcher
                        placement={repositorySwitcherPlacement}
                        currentPath={repository.path}
                        starters={starters}
                        onClose={() => setRepositorySwitcherPlacement(null)}
                        onOpen={openRepository}
                        onCloseRepository={closeRepository}
                    />
                    {starters.cloneDialog && <CloneDialog {...starters.cloneDialog} />}
                    {status && branchSwitching.blockedSwitch && (
                        <OverwrittenChangesDialog
                            blockedSwitch={branchSwitching.blockedSwitch}
                            status={status}
                            onStashAndSwitch={branchSwitching.stashAndSwitch}
                            onStay={branchSwitching.stayOnBranch}
                        />
                    )}
                    {branchSwitching.branchInOtherWorktree && (
                        <BranchInOtherWorktreeDialog
                            branchInOtherWorktree={branchSwitching.branchInOtherWorktree}
                            onOpenFolder={(folder) => {
                                branchSwitching.stayOnBranch()
                                window.api
                                    .openRepositoryInNewWindow(folder)
                                    .catch((error: unknown) =>
                                        raiseNotification('error', errorMessage(error))
                                    )
                            }}
                            onClose={branchSwitching.stayOnBranch}
                        />
                    )}
                    {status && branchJoining.mergeBranchName !== null && (
                        <MergeDialog
                            branchName={branchJoining.mergeBranchName}
                            currentBranchName={currentBranchLabel(status.branchName)}
                            onMerge={branchJoining.join}
                            onCancel={branchJoining.closeMerge}
                        />
                    )}
                    {status && branchJoining.blockedJoin && (
                        <BlockedJoinDialog
                            blockedJoin={branchJoining.blockedJoin}
                            status={status}
                            currentBranchName={currentBranchLabel(status.branchName)}
                            onStashAndJoin={branchJoining.stashAndJoin}
                            onClose={branchJoining.closeBlockedJoin}
                        />
                    )}
                    {status && branchJoining.stoppedJoin && (
                        <StoppedCommandDialog
                            commandName={joinTitle(
                                branchJoining.stoppedJoin.request,
                                currentBranchLabel(status.branchName)
                            )}
                            hasConflicts={branchJoining.stoppedJoin.hasConflicts}
                            output={branchJoining.stoppedJoin.output}
                            abortPreview={abortPreview(branchJoining.stoppedJoin.request.join)}
                            abortLabel={`Abort ${branchJoining.stoppedJoin.request.join}`}
                            onAbort={branchJoining.abort}
                            onGoToChanges={() => {
                                branchJoining.closeStoppedJoin()
                                showView('changes')
                            }}
                        />
                    )}
                    {status && commitActions.resetCommitHash !== null && (
                        <ResetBranchDialog
                            commitHash={commitActions.resetCommitHash}
                            branchName={status.branchName}
                            status={status}
                            offersKeep={commitActions.isFromReflog}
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
                        <StoppedCommandDialog
                            commandName={replayTitle(
                                commitActions.stoppedReplay.replay,
                                commitActions.stoppedReplay.commitHash
                            )}
                            hasConflicts={commitActions.stoppedReplay.hasConflicts}
                            output={commitActions.stoppedReplay.output}
                            abortPreview={abortReplayPreview(commitActions.stoppedReplay.replay)}
                            abortLabel={`Abort ${commitActions.stoppedReplay.replay}`}
                            onAbort={commitActions.abortReplay}
                            onGoToChanges={() => {
                                commitActions.closeStoppedReplay()
                                showView('changes')
                            }}
                        />
                    )}
                    {rewrite.dialog?.kind === 'reword' && (
                        <RewordDialog
                            commitHash={rewrite.dialog.commitHash}
                            runCommand={state.runCommand}
                            onRewritten={rewrite.finish}
                            onCancel={rewrite.close}
                        />
                    )}
                    {rewrite.dialog?.kind === 'squash' && (
                        <SquashDialog
                            commitHash={rewrite.dialog.commitHash}
                            runCommand={state.runCommand}
                            onRewritten={rewrite.finish}
                            onCancel={rewrite.close}
                        />
                    )}
                    {rewrite.dialog?.kind === 'drop' && (
                        <DropDialog
                            commitHash={rewrite.dialog.commitHash}
                            runCommand={state.runCommand}
                            onRewritten={rewrite.finish}
                            onCancel={rewrite.close}
                            onStopped={(commitHash, result) =>
                                rewrite.showStopped(`Drop of ${shortHashOf(commitHash)}`, result)
                            }
                            onStashConflict={warnAboutStashConflict}
                        />
                    )}
                    {rewrite.stopped !== null && (
                        <StoppedCommandDialog
                            commandName={rewrite.stopped.commandName}
                            hasConflicts={rewrite.stopped.hasConflicts}
                            output={rewrite.stopped.output}
                            abortPreview={abortPreview('rebase')}
                            abortLabel="Abort rebase"
                            onAbort={() => {
                                rewrite.closeStopped()
                                void abortOperation(state.runCommand)
                            }}
                            onGoToChanges={() => {
                                rewrite.closeStopped()
                                showView('changes')
                            }}
                        />
                    )}
                    {commandOutput.isOpen &&
                        (status?.operation?.running || status?.operation?.pause?.why === 'command') && (
                            <CommandOutputDialog
                                // Each new stop resets the typed command to the one git stopped at.
                                key={status.operation.running ? 'running' : stopKeyOf(status.operation)}
                                operation={status.operation}
                                changedCount={countTrackedChanges(status)}
                                refreshCount={state.refreshCount}
                                steps={operationSteps}
                                stepBlockedReason={stepBlockedReason}
                                onStep={closeRemainingForStep}
                                runCommand={state.runCommand}
                                onClose={commandOutput.close}
                                onGoToChanges={() => {
                                    commandOutput.close()
                                    showView('changes')
                                }}
                            />
                        )}
                    {rebaseList.isAskingToDiscard && (
                        <ConfirmDiscardDialog
                            title={discardQuestion.title}
                            onDiscard={rebaseList.discard}
                            onKeepEditing={rebaseList.keepEditing}
                        >
                            {discardQuestion.detail}
                        </ConfirmDiscardDialog>
                    )}
                    <BranchDialogs actions={branchActions} branches={state.branches} />
                    {commitActions.createBranchCommitHash !== null && (
                        <CreateBranchDialog
                            commitHash={commitActions.createBranchCommitHash}
                            branches={state.branches}
                            startsSwitching={!commitActions.isFromReflog}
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
                    {remoteActions.isAddOpen && (
                        <RemoteDialog
                            remote={null}
                            remotes={state.remotes}
                            onSubmit={remoteActions.add}
                            onCancel={remoteActions.closeDialog}
                        />
                    )}
                    {remoteActions.remoteToEdit !== null && (
                        <RemoteDialog
                            remote={remoteActions.remoteToEdit}
                            remotes={state.remotes}
                            onSubmit={(newName, newUrl) =>
                                remoteActions.remoteToEdit &&
                                remoteActions.edit(remoteActions.remoteToEdit.name, newName, newUrl)
                            }
                            onCancel={remoteActions.closeDialog}
                        />
                    )}
                    {remoteActions.remoteToRemove !== null && (
                        <RemoveRemoteDialog
                            remote={remoteActions.remoteToRemove}
                            onRemove={() =>
                                remoteActions.remoteToRemove &&
                                remoteActions.remove(remoteActions.remoteToRemove.name)
                            }
                            onCancel={remoteActions.closeDialog}
                        />
                    )}
                    {stashActions.newStash !== null && status && (
                        <StashDialog
                            state={stashActions.newStash}
                            status={status}
                            onStash={stashActions.push}
                            onCancel={stashActions.closeDialog}
                        />
                    )}
                    {stashActions.pushToConfirm !== null && (
                        <StashDuringOperationDialog
                            {...stashActions.pushToConfirm}
                            onStash={stashActions.confirmPush}
                            onCancel={stashActions.closeDialog}
                        />
                    )}
                    {stashActions.stashToDrop !== null && (
                        <DropStashDialog
                            stash={stashActions.stashToDrop}
                            onDrop={() =>
                                stashActions.stashToDrop && stashActions.drop(stashActions.stashToDrop)
                            }
                            onCancel={stashActions.closeDialog}
                        />
                    )}
                    {stashActions.isDroppingAll && (
                        <DropAllStashesDialog
                            stashCount={state.stashes.length}
                            onDrop={stashActions.dropAll}
                            onCancel={stashActions.closeDialog}
                        />
                    )}
                    {stashActions.fileToRestore !== null && (
                        <RestoreStashFileDialog
                            stash={stashActions.fileToRestore.stash}
                            file={stashActions.fileToRestore.change}
                            onRestore={stashActions.restoreFile}
                            onCancel={stashActions.closeDialog}
                        />
                    )}
                    {stashToBranch !== null && (
                        <BranchNameDialog
                            title={`Create branch from ${stashNameOf(stashToBranch.index)}`}
                            initialName=""
                            branches={state.branches}
                            submitLabel="Create branch"
                            actionOf={(branchName) => branchFromStashAction(branchName, stashToBranch.index)}
                            onSubmit={(branchName) => stashActions.createBranch(stashToBranch, branchName)}
                            onCancel={stashActions.closeDialog}
                        />
                    )}
                    {commandBar && <CommandStrip preview={preview} records={records} />}
                    <Toasts aboveCommandBar={commandBar} />
                </div>
            </RepositoryLockContext>
        </SetCommandPreviewContext>
    )
}
