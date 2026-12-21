import { ArrowDown, ArrowUp, LoaderCircle, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type { PullMode } from '../../../shared/git-actions'
import type { Branch, RemoteOnlyCommits, RepositoryStatus } from '../../../shared/repository-types'
import { NOTIFICATION_SOURCES } from '../../../shared/notifications'
import { raiseNotification, resolveNotifications } from '../notifications/raise-notification'
import { errorMessage } from '../error-message'
import type { PushRemoteChanges } from '../../../shared/push-remote'
import {
    fetchFromRemotePreview,
    fetchPreview,
    pullFromRemotePreview,
    pullPreview,
    pushPreview,
    pushToRemotePreview
} from '../sync-previews'
import { useSettings } from '../settings/settings-context'
import { syncStateOf } from '../sync-state'
import { useAutoFetch } from '../use-auto-fetch'
import { useMenuCommand } from '../use-menu-command'
import { CommandButton } from './CommandButton'
import { DivergedPullDialog } from './DivergedPullDialog'
import { DivergedPushDialog } from './DivergedPushDialog'
import { ForcePushDialog } from './ForcePushDialog'
import { PublishBranchDialog } from './PublishBranchDialog'
import { SyncRemoteMenu, type SyncMenuRow } from './SyncRemoteMenu'

const NO_REMOTE_HINT = 'This repository has no remote'
const NO_UPSTREAM_HINT = "This branch isn't tracking a remote branch yet"

const SUMMARY_TITLE = 'Where this branch syncs'
const ARROW_BUTTON_CLASS = 'button border-l-0 px-1.5 focus-visible:z-10 disabled:cursor-default'

// A remote's name in a button, cut short when it is long.
function RemoteName({ remote }: { remote: string }): React.JSX.Element {
    return <span className="inline-block max-w-[11ch] truncate align-bottom">{remote}</span>
}

// What the Push menu says it changed, so that the change can be undone.
interface PushRemoteChange {
    branchName: string
    remote: string
    scope: 'branch' | 'all-branches'
    // The settings as they were before, so Undo can restore them.
    previous: PushRemoteChanges
}

function TrackCount({
    count,
    description
}: {
    count: number
    description: string
}): React.JSX.Element | null {
    if (count === 0) return null

    return (
        <span className="pill min-h-4.5 bg-hover px-1.5 text-ink-2">
            <span aria-hidden="true">{count}</span>
            <span className="sr-only">
                {count} {description}
            </span>
        </span>
    )
}

interface SyncButtonsProps {
    repositoryPath: string
    status: RepositoryStatus
    branches: Branch[]
    runCommand(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null>
    /** Adds a command that already ran to the command history. */
    onRecord(record: CommandRecord): void
}

export function SyncButtons({
    repositoryPath,
    status,
    branches,
    runCommand,
    onRecord
}: SyncButtonsProps): React.JSX.Element {
    const [runningCommand, setRunningCommand] = useState<'fetch' | 'pull' | 'push' | null>(null)
    const isRunning = runningCommand !== null
    const isPushing = runningCommand === 'push'
    const [openDialog, setOpenDialog] = useState<
        'publish' | 'diverged' | 'push-diverged' | 'force-push' | null
    >(null)
    // The remote chosen in the Push menu to publish to; null when the Push button was clicked.
    const [publishRemote, setPublishRemote] = useState<string | null>(null)
    const [openMenu, setOpenMenu] = useState<'fetch' | 'pull' | 'push' | null>(null)
    const [pushRemoteChange, setPushRemoteChange] = useState<PushRemoteChange | null>(null)
    // What the upstream has that this branch doesn't, read when Push is clicked on a diverged branch.
    const [remoteOnly, setRemoteOnly] = useState<RemoteOnlyCommits | null>(null)
    const sync = syncStateOf(status, branches)
    const { pullBehavior } = useSettings().settings
    const canFetch = !isRunning && sync.hasRemote
    const autoFetch = useAutoFetch({
        repositoryPath,
        canFetch,
        async fetchQuietly() {
            let record: CommandRecord | null = null
            setRunningCommand('fetch')
            // Returning null from the command keeps the automatic fetch out of the command history.
            await runCommand(async () => {
                record = await window.api.fetch()
                return null
            })
            setRunningCommand(null)
            return record
        }
    })

    async function run(
        kind: 'fetch' | 'pull' | 'push',
        command: () => Promise<CommandRecord>
    ): Promise<void> {
        setOpenDialog(null)
        setRunningCommand(kind)
        const record = await runCommand(command)
        setRunningCommand(null)
        if (record === null) return
        if (record.exitCode === 0) {
            resolveNotifications(NOTIFICATION_SOURCES.sync)
            autoFetch.resume()
        } else {
            raiseNotification(
                'error',
                record.output || `${record.typedCommand} failed`,
                NOTIFICATION_SOURCES.sync
            )
        }
    }

    function pull(): void {
        if (pullBehavior !== 'fast-forward-or-ask') void run('pull', () => window.api.pull(pullBehavior))
        else if (sync.isDiverged) setOpenDialog('diverged')
        else void run('pull', () => window.api.pull('fast-forward-only'))
    }

    async function push(): Promise<void> {
        if (sync.publishTarget !== null) {
            setPublishRemote(null)
            setOpenDialog('publish')
        } else if (sync.isDiverged && !sync.isSplit) {
            let remote: RemoteOnlyCommits
            try {
                remote = await window.api.readRemoteOnlyCommits()
            } catch (error) {
                raiseNotification('error', errorMessage(error), NOTIFICATION_SOURCES.sync)
                return
            }
            setRemoteOnly(remote)
            setOpenDialog(remote.replacedHere ? 'force-push' : 'push-diverged')
        } else {
            void run('push', () => window.api.push())
        }
    }

    function pushTo(remote: string): void {
        if (sync.publishTarget !== null) {
            setPublishRemote(remote)
            setOpenDialog('publish')
        } else if (remote === sync.pushRemote) {
            void push()
        } else {
            void run('push', () => window.api.push(remote))
        }
    }

    function pullThenPush(mode: PullMode): void {
        void run('push', async () => {
            const records = await window.api.pullThenPush(mode)
            // runCommand adds the last command to the history.
            records.slice(0, -1).forEach(onRecord)
            return records[records.length - 1]
        })
    }

    function fetch(): void {
        void run('fetch', () => window.api.fetch())
    }

    // Returns whether the settings were changed.
    async function changePushRemotes(changes: PushRemoteChanges): Promise<boolean> {
        let isChanged = false
        await runCommand(async () => {
            const records = await window.api.setPushRemotes(changes)
            records.slice(0, -1).forEach(onRecord)
            const last = records[records.length - 1] ?? null
            if (last !== null && last.exitCode !== 0) {
                raiseNotification(
                    'error',
                    last.output || `${last.typedCommand} failed`,
                    NOTIFICATION_SOURCES.sync
                )
            } else {
                isChanged = true
            }
            return last
        })
        return isChanged
    }

    async function makePushRemote(remote: string): Promise<void> {
        if (status.branchName === null) return
        const previous = { branch: status.branchPushRemote, allBranches: status.allBranchesPushRemote }
        if (await changePushRemotes({ branch: remote })) {
            setPushRemoteChange({ branchName: status.branchName, remote, scope: 'branch', previous })
        }
    }

    async function makePushRemoteForAllBranches(change: PushRemoteChange): Promise<void> {
        if (await changePushRemotes({ branch: null, allBranches: change.remote })) {
            setPushRemoteChange({ ...change, scope: 'all-branches' })
        }
    }

    async function undoPushRemoteChange(change: PushRemoteChange): Promise<void> {
        if (await changePushRemotes(change.previous)) setPushRemoteChange(null)
    }

    function fetchFrom(remote: string): void {
        void run('fetch', () => window.api.fetchRemote(remote))
    }

    // A pull from a remote that isn't the upstream's goes ahead without the dialog about diverged branches, which
    // compares with the upstream. With the pullBehavior value 'fast-forward-or-ask', it only fast-forwards.
    const oneOffPullMode: PullMode =
        pullBehavior === 'fast-forward-or-ask' ? 'fast-forward-only' : pullBehavior

    function pullFrom(remote: string): void {
        if (remote === sync.pullRemote) pull()
        else void run('pull', () => window.api.pull(oneOffPullMode, remote))
    }

    function setMenuOpen(menu: 'fetch' | 'pull' | 'push', isOpen: boolean): void {
        setOpenMenu(isOpen ? menu : null)
        if (!isOpen) setPushRemoteChange(null)
    }

    const canPull = !isRunning && sync.canPull
    const canPush = !isRunning && sync.canPush
    useMenuCommand('fetch', canFetch ? fetch : null)
    useMenuCommand('pull', canPull ? pull : null)
    useMenuCommand('push', canPush ? () => void push() : null)

    const hasRemoteChoice = status.remotes.length >= 2
    function openMenuOnRightClick(
        event: React.MouseEvent,
        menu: 'fetch' | 'pull' | 'push',
        isEnabled: boolean
    ): void {
        if (!hasRemoteChoice || !isEnabled) return
        event.preventDefault()
        setMenuOpen(menu, true)
    }
    const shownPushRemoteChange =
        pushRemoteChange !== null && pushRemoteChange.branchName === status.branchName
            ? pushRemoteChange
            : null
    const pushRows: SyncMenuRow[] = status.remotes.map((remote) => {
        const isOn = remote === sync.pushRemote
        return {
            label: remote,
            preview: pushToRemotePreview(status, remote),
            onSelect: () => pushTo(remote),
            pin: {
                isOn,
                hoverText: isOn ? `This branch pushes to ${remote}` : `Always push this branch to ${remote}`,
                onSelect: () => void makePushRemote(remote)
            }
        }
    })
    const fetchRows: SyncMenuRow[] = [
        { label: 'All remotes', preview: fetchPreview(), onSelect: fetch },
        ...status.remotes.map((remote) => ({
            label: remote,
            preview: fetchFromRemotePreview(remote),
            onSelect: () => fetchFrom(remote)
        }))
    ]
    const pullRows: SyncMenuRow[] = status.remotes.map((remote) => ({
        label: remote,
        preview:
            remote === sync.pullRemote
                ? pullPreview(sync.isDiverged, pullBehavior)
                : pullFromRemotePreview(status, oneOffPullMode, remote),
        onSelect: () => pullFrom(remote)
    }))
    const syncSummary = [
        { name: 'Fetch', value: 'All remotes' },
        { name: 'Pull', value: status.upstream ?? 'No upstream branch' },
        { name: 'Push', value: sync.pushRemote ?? 'No remote' }
    ]
    const noRemoteHint = sync.hasRemote ? undefined : NO_REMOTE_HINT
    const pullHint =
        sync.hasRemote && status.branchName !== null && status.upstream === null
            ? NO_UPSTREAM_HINT
            : noRemoteHint

    return (
        <>
            <div className="flex">
                <CommandButton
                    className="button rounded-r-none focus-visible:z-10"
                    disabled={!canFetch}
                    title={noRemoteHint}
                    preview={fetchPreview()}
                    menuCommand="fetch"
                    onClick={fetch}
                    onContextMenu={(event) => openMenuOnRightClick(event, 'fetch', canFetch)}
                >
                    <RefreshCw className="size-4" aria-hidden="true" />
                    <span className="centered-label">Fetch</span>
                </CommandButton>
                {hasRemoteChoice && (
                    <SyncRemoteMenu
                        arrowLabel="Fetch from a different remote"
                        arrowClassName={`${ARROW_BUTTON_CLASS} rounded-none`}
                        heading="Fetch from"
                        rows={fetchRows}
                        isDisabled={!canFetch}
                        summaryTitle={SUMMARY_TITLE}
                        summary={syncSummary}
                        isOpen={openMenu === 'fetch'}
                        onOpenChange={(isOpen) => setMenuOpen('fetch', isOpen)}
                    />
                )}
                <CommandButton
                    className="button rounded-none border-l-0 focus-visible:z-10"
                    disabled={!canPull}
                    title={pullHint}
                    preview={pullPreview(sync.isDiverged, pullBehavior)}
                    menuCommand="pull"
                    label={
                        hasRemoteChoice && sync.pullRemote !== null
                            ? `Pull ${status.branchName ?? ''} from ${sync.pullRemote}`
                            : undefined
                    }
                    onClick={pull}
                    onContextMenu={(event) => openMenuOnRightClick(event, 'pull', canPull)}
                >
                    <ArrowDown className="size-4" aria-hidden="true" />
                    <span className="centered-label">
                        {sync.isSplit && sync.pullRemote !== null ? (
                            <>
                                Pull from <RemoteName remote={sync.pullRemote} />
                            </>
                        ) : (
                            'Pull'
                        )}
                    </span>
                    <TrackCount count={sync.behind} description="to pull" />
                </CommandButton>
                {hasRemoteChoice && (
                    <SyncRemoteMenu
                        arrowLabel="Pull from a different remote"
                        arrowClassName={`${ARROW_BUTTON_CLASS} rounded-none`}
                        heading="Pull once from"
                        rows={pullRows}
                        isDisabled={!canPull}
                        summaryTitle={SUMMARY_TITLE}
                        summary={syncSummary}
                        isOpen={openMenu === 'pull'}
                        onOpenChange={(isOpen) => setMenuOpen('pull', isOpen)}
                    />
                )}
                <CommandButton
                    className={`button border-l-0 focus-visible:z-10 ${hasRemoteChoice ? 'rounded-none' : 'rounded-l-none'} ${isPushing ? 'disabled:cursor-progress disabled:opacity-100' : ''}`}
                    disabled={!canPush}
                    title={noRemoteHint}
                    preview={pushPreview(sync.publishTarget)}
                    menuCommand="push"
                    label={
                        hasRemoteChoice && sync.pushRemote !== null
                            ? `Push ${status.branchName ?? ''} to ${sync.pushRemote}`
                            : undefined
                    }
                    onClick={() => void push()}
                    onContextMenu={(event) => openMenuOnRightClick(event, 'push', canPush)}
                >
                    {isPushing ? (
                        <>
                            <LoaderCircle
                                className="size-4 animate-spin motion-reduce:animate-none"
                                aria-hidden="true"
                            />
                            <span className="centered-label">Pushing…</span>
                        </>
                    ) : (
                        <>
                            <ArrowUp className="size-4" aria-hidden="true" />
                            <span className="centered-label">
                                {sync.isSplit && sync.pushRemote !== null ? (
                                    <>
                                        Push to <RemoteName remote={sync.pushRemote} />
                                    </>
                                ) : (
                                    'Push'
                                )}
                            </span>
                            <TrackCount count={sync.ahead} description="to push" />
                        </>
                    )}
                </CommandButton>
                {hasRemoteChoice && (
                    <SyncRemoteMenu
                        arrowLabel="Push to a different remote"
                        arrowClassName={`${ARROW_BUTTON_CLASS} rounded-l-none`}
                        heading="Push once to"
                        rows={pushRows}
                        isDisabled={!canPush}
                        change={
                            shownPushRemoteChange === null
                                ? undefined
                                : {
                                      text:
                                          shownPushRemoteChange.scope === 'branch'
                                              ? `This branch now pushes to ${shownPushRemoteChange.remote}`
                                              : `All branches now push to ${shownPushRemoteChange.remote}`,
                                      actions: [
                                          {
                                              label: 'Undo',
                                              onSelect: () => void undoPushRemoteChange(shownPushRemoteChange)
                                          },
                                          ...(shownPushRemoteChange.scope === 'branch'
                                              ? [
                                                    {
                                                        label: 'Use for all branches',
                                                        onSelect: () =>
                                                            void makePushRemoteForAllBranches(
                                                                shownPushRemoteChange
                                                            )
                                                    }
                                                ]
                                              : [])
                                      ]
                                  }
                        }
                        summaryTitle={SUMMARY_TITLE}
                        summary={syncSummary}
                        isOpen={openMenu === 'push'}
                        onOpenChange={(isOpen) => setMenuOpen('push', isOpen)}
                    />
                )}
            </div>
            {openDialog === 'publish' && sync.publishTarget !== null && (
                <PublishBranchDialog
                    target={{ ...sync.publishTarget, remote: publishRemote ?? sync.publishTarget.remote }}
                    onPublish={(remote) => void run('push', () => window.api.push(remote))}
                    onCancel={() => setOpenDialog(null)}
                />
            )}
            {openDialog === 'diverged' && status.branchName !== null && status.upstream !== null && (
                <DivergedPullDialog
                    branchName={status.branchName}
                    upstream={status.upstream}
                    ahead={sync.ahead}
                    behind={sync.behind}
                    onChoose={(mode: PullMode) => void run('pull', () => window.api.pull(mode))}
                    onCancel={() => setOpenDialog(null)}
                />
            )}
            {openDialog === 'push-diverged' && status.branchName !== null && status.upstream !== null && (
                <DivergedPushDialog
                    branchName={status.branchName}
                    upstream={status.upstream}
                    ahead={sync.ahead}
                    behind={sync.behind}
                    onPullThenPush={pullThenPush}
                    onOverwrite={() => setOpenDialog('force-push')}
                    onCancel={() => setOpenDialog(null)}
                />
            )}
            {openDialog === 'force-push' && status.upstream !== null && remoteOnly !== null && (
                <ForcePushDialog
                    upstream={status.upstream}
                    remote={remoteOnly}
                    onForcePush={(checkIncludes) =>
                        void run('push', () => window.api.forcePush(checkIncludes))
                    }
                    onCancel={() => setOpenDialog(null)}
                />
            )}
        </>
    )
}
