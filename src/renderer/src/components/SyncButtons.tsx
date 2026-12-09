import { ArrowDown, ArrowUp, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type { PullMode } from '../../../shared/git-actions'
import type { Branch, RemoteOnlyCommits, RepositoryStatus } from '../../../shared/repository-types'
import { NOTIFICATION_SOURCES } from '../../../shared/notifications'
import { raiseNotification, resolveNotifications } from '../notifications/raise-notification'
import { errorMessage } from '../error-message'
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
}

export function SyncButtons({
    repositoryPath,
    status,
    branches,
    runCommand
}: SyncButtonsProps): React.JSX.Element {
    const [isRunning, setIsRunning] = useState(false)
    const [openDialog, setOpenDialog] = useState<
        'publish' | 'diverged' | 'push-diverged' | 'force-push' | null
    >(null)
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
            setIsRunning(true)
            // Returning null from the command keeps the automatic fetch out of the command history.
            await runCommand(async () => {
                record = await window.api.fetch()
                return null
            })
            setIsRunning(false)
            return record
        }
    })

    async function run(command: () => Promise<CommandRecord>): Promise<boolean> {
        setOpenDialog(null)
        setIsRunning(true)
        const record = await runCommand(command)
        setIsRunning(false)
        if (record === null) return false
        if (record.exitCode === 0) {
            resolveNotifications(NOTIFICATION_SOURCES.sync)
            autoFetch.resume()
            return true
        } else {
            raiseNotification(
                'error',
                record.output || `${record.typedCommand} failed`,
                NOTIFICATION_SOURCES.sync
            )
            return false
        }
    }

    function pull(): void {
        if (pullBehavior !== 'fast-forward-or-ask') void run(() => window.api.pull(pullBehavior))
        else if (sync.isDiverged) setOpenDialog('diverged')
        else void run(() => window.api.pull('fast-forward-only'))
    }

    async function push(): Promise<void> {
        if (sync.publishTarget !== null) {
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
            void run(() => window.api.push())
        }
    }

    async function pullThenPush(mode: PullMode): Promise<void> {
        if (await run(() => window.api.pull(mode))) await run(() => window.api.push())
    }

    function fetch(): void {
        void run(() => window.api.fetch())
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
                <CommandButton
                    className="button rounded-l-none border-l-0 focus-visible:z-10"
                    disabled={!canPush}
                    title={noRemoteHint}
                    preview={pushPreview(sync.publishTarget)}
                    menuCommand="push"
                    onClick={() => void push()}
                >
                    <ArrowUp className="size-4" aria-hidden="true" />
                    <span className="centered-label">Push</span>
                    <TrackCount count={sync.ahead} description="to push" />
                </CommandButton>
            </div>
            {openDialog === 'publish' && sync.publishTarget !== null && (
                <PublishBranchDialog
                    target={sync.publishTarget}
                    onPublish={() => void run(() => window.api.push())}
                    onCancel={() => setOpenDialog(null)}
                />
            )}
            {openDialog === 'diverged' && status.branchName !== null && status.upstream !== null && (
                <DivergedPullDialog
                    branchName={status.branchName}
                    upstream={status.upstream}
                    ahead={sync.ahead}
                    behind={sync.behind}
                    onChoose={(mode: PullMode) => void run(() => window.api.pull(mode))}
                    onCancel={() => setOpenDialog(null)}
                />
            )}
            {openDialog === 'push-diverged' && status.branchName !== null && status.upstream !== null && (
                <DivergedPushDialog
                    branchName={status.branchName}
                    upstream={status.upstream}
                    ahead={sync.ahead}
                    behind={sync.behind}
                    onPullThenPush={(mode) => void pullThenPush(mode)}
                    onOverwrite={() => setOpenDialog('force-push')}
                    onCancel={() => setOpenDialog(null)}
                />
            )}
            {openDialog === 'force-push' && status.upstream !== null && remoteOnly !== null && (
                <ForcePushDialog
                    upstream={status.upstream}
                    remote={remoteOnly}
                    onForcePush={(checkIncludes) => void run(() => window.api.forcePush(checkIncludes))}
                    onCancel={() => setOpenDialog(null)}
                />
            )}
        </>
    )
}
