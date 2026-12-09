import { Info } from 'lucide-react'
import type { UpdateState } from '../../../shared/update-types'
import { useUpdateStatus } from '../updates/use-update-status'
import { TextTooltip } from '../components/TextTooltip'

const ADMIN_UPDATE_EXPLANATION =
    'GitLantern is installed for all users, so Windows asks for administrator permission to install each update.'

function UpdateStateLine({ state }: { state: UpdateState }): React.JSX.Element | null {
    switch (state.kind) {
        case 'idle':
            return null
        case 'checking':
            return <span>Checking…</span>
        case 'up-to-date':
            return <span>GitLantern is up to date.</span>
        case 'downloading':
            return <span>Downloading {state.version}…</span>
        case 'available':
            return (
                <>
                    <span className="min-w-0 flex-1">{state.version} is available.</span>
                    <button className="button" type="button" onClick={() => void window.api.downloadUpdate()}>
                        Download
                    </button>
                </>
            )
        case 'ready':
            return (
                <>
                    <span className="min-w-0 flex-1">{state.version} installs when you quit.</span>
                    <button className="button" type="button" onClick={() => void window.api.installUpdate()}>
                        Restart now
                    </button>
                </>
            )
        case 'failed':
            return (
                <>
                    <span className="min-w-0 flex-1">Couldn&apos;t check for updates.</span>
                    <button className="button" type="button" onClick={() => void window.api.showLogs()}>
                        Open logs
                    </button>
                </>
            )
    }
}

/** The version, the button to check for updates and how the update stands. */
export function UpdatesPanel(): React.JSX.Element | null {
    const status = useUpdateStatus()

    if (status === null) return null
    const { state } = status
    const isBusy = state.kind === 'checking' || state.kind === 'downloading'

    return (
        <div className="setting-row gap-1">
            <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 font-medium">GitLantern {status.currentVersion}</span>
                <button
                    className="button"
                    type="button"
                    disabled={isBusy || !status.canCheck}
                    onClick={() => void window.api.checkForUpdates()}
                >
                    Check for updates
                </button>
            </div>
            <div className="flex items-center gap-2 text-small text-ink-2" role="status">
                {status.canCheck ? (
                    <UpdateStateLine state={state} />
                ) : (
                    <span>Updates aren&apos;t available in development builds.</span>
                )}
            </div>
            {status.installNeedsAdmin && (
                <div className="flex items-center gap-1.5 text-small text-ink-2">
                    <span>Updates will ask for administrator permission.</span>
                    <TextTooltip text={ADMIN_UPDATE_EXPLANATION}>
                        <span className="cursor-help" tabIndex={0}>
                            <Info className="size-4 flex-none" aria-hidden="true" />
                            <span className="sr-only">{ADMIN_UPDATE_EXPLANATION}</span>
                        </span>
                    </TextTooltip>
                </div>
            )}
        </div>
    )
}
