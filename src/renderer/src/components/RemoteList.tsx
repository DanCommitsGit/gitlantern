import { Cloud, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Remote } from '../../../shared/repository-types'
import { shortRemoteUrls } from '../remote-urls/short-remote-urls'
import { useSettings } from '../settings/settings-context'
import { RemoteRow } from './RemoteRow'
import { SidebarSection } from './SidebarSection'

interface RemoteListProps {
    remotes: Remote[]
    initialIsCollapsed: boolean
    isRunning: boolean
    // The remote named by remote.pushDefault, or null when it is not set.
    pushDefaultRemoteName: string | null
    // The remote being fetched from, or null.
    fetchingRemoteName: string | null
    onAdd(): void
    onFetch(remoteName: string): void
    // Makes a plain push of every branch without its own setting go to the remote, or with null stops doing that.
    onSetPushDefault(remoteName: string | null): void
    onEdit(remote: Remote): void
    onRemove(remote: Remote): void
}

export function RemoteList({
    remotes,
    initialIsCollapsed,
    isRunning,
    pushDefaultRemoteName,
    fetchingRemoteName,
    onAdd,
    onFetch,
    onSetPushDefault,
    onEdit,
    onRemove
}: RemoteListProps): React.JSX.Element {
    // Remotes whose branches are shown. Not saved.
    const [expandedRemoteNames, setExpandedRemoteNames] = useState<string[]>([])
    const { remoteUrlStyle, remoteUrlRules } = useSettings().settings
    const shortUrls = useMemo(() => shortRemoteUrls(remotes, remoteUrlRules), [remotes, remoteUrlRules])

    function toggleRemote(remoteName: string): void {
        setExpandedRemoteNames(
            expandedRemoteNames.includes(remoteName)
                ? expandedRemoteNames.filter((name) => name !== remoteName)
                : [...expandedRemoteNames, remoteName]
        )
    }

    return (
        <SidebarSection
            title="Remotes"
            icon={Cloud}
            initialIsCollapsed={initialIsCollapsed}
            saveCollapsed={window.api.saveRemoteListCollapsed}
            actions={
                <button
                    className="button button-quiet min-h-6 px-1.5"
                    type="button"
                    aria-label="Add remote"
                    disabled={isRunning}
                    onClick={onAdd}
                >
                    <Plus className="size-4" aria-hidden="true" />
                    <span className="centered-label">New</span>
                </button>
            }
        >
            {remotes.length === 0 && <p className="py-0.5 pr-3 pl-8.5 text-small text-ink-2">No remotes</p>}
            {remotes.map((remote) => (
                <RemoteRow
                    key={remote.name}
                    remote={remote}
                    shortUrl={remoteUrlStyle === 'short' ? (shortUrls.get(remote.name) ?? null) : null}
                    isExpanded={expandedRemoteNames.includes(remote.name)}
                    isFetching={fetchingRemoteName === remote.name}
                    isRunning={isRunning}
                    isPushDefault={remote.name === pushDefaultRemoteName}
                    onToggle={() => toggleRemote(remote.name)}
                    onFetch={() => onFetch(remote.name)}
                    onTogglePushDefault={() =>
                        onSetPushDefault(remote.name === pushDefaultRemoteName ? null : remote.name)
                    }
                    onEdit={() => onEdit(remote)}
                    onRemove={() => onRemove(remote)}
                />
            ))}
        </SidebarSection>
    )
}
