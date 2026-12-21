import { ArrowDown, ArrowUp, LoaderCircle, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type { PullMode } from '../../../shared/git-actions'
import type { Branch, RemoteOnlyCommits, RepositoryStatus } from '../../../shared/repository-types'
import { NOTIFICATION_SOURCES } from '../../../shared/notifications'
import { raiseNotification, resolveNotifications } from '../notifications/raise-notification'
import { errorMessage } from '../error-message'
import { defaultPushRemoteOf } from '../../../shared/publish-target'
import { pushMenuItems } from '../push-menu-items'
import { fetchPreview, pullPreview, pushPreview } from '../sync-previews'
import { useSettings } from '../settings/settings-context'
import { syncStateOf } from '../sync-state'
import { useAutoFetch } from '../use-auto-fetch'
import { useMenuCommand } from '../use-menu-command'
import { CommandButton } from './CommandButton'
import { DivergedPullDialog } from './DivergedPullDialog'
import { DivergedPushDialog } from './DivergedPushDialog'
import { ForcePushDialog } from './ForcePushDialog'
import { PublishBranchDialog } from './PublishBranchDialog'
import { ContextMenu } from './ContextMenu'

const NO_REMOTE_HINT = 'This repository has no remote'
const NO_UPSTREAM_HINT = "This branch isn't tracking a remote branch yet"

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
        } else if (sync.isDiverged) {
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
        } else if (remote === defaultPushRemoteOf(status)) {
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

    const canPull = !isRunning && sync.canPull
    const canPush = !isRunning && sync.canPush
    useMenuCommand('fetch', canFetch ? fetch : null)
    useMenuCommand('pull', canPull ? pull : null)
    useMenuCommand('push', canPush ? () => void push() : null)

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
                >
                    <RefreshCw className="size-4" aria-hidden="true" />
                    <span className="centered-label">Fetch</span>
                </CommandButton>
                <CommandButton
                    className="button rounded-none border-l-0 focus-visible:z-10"
                    disabled={!canPull}
                    title={pullHint}
                    preview={pullPreview(sync.isDiverged, pullBehavior)}
                    menuCommand="pull"
                    onClick={pull}
                >
                    <ArrowDown className="size-4" aria-hidden="true" />
                    <span className="centered-label">Pull</span>
                    <TrackCount count={sync.behind} description="to pull" />
                </CommandButton>
                <ContextMenu items={pushMenuItems(status, !canPush, pushTo)}>
                    <CommandButton
                        className={`button rounded-l-none border-l-0 focus-visible:z-10 ${isPushing ? 'disabled:cursor-progress disabled:opacity-100' : ''}`}
                        disabled={!canPush}
                        title={noRemoteHint}
                        preview={pushPreview(sync.publishTarget)}
                        menuCommand="push"
                        onClick={() => void push()}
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
                                <span className="centered-label">Push</span>
                                <TrackCount count={sync.ahead} description="to push" />
                            </>
                        )}
                    </CommandButton>
                </ContextMenu>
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
