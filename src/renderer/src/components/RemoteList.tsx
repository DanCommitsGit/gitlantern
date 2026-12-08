import { ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Remote } from '../../../shared/repository-types'
import { shortRemoteUrls } from '../remote-urls/short-remote-urls'
import { useSettings } from '../settings/settings-context'
import { RemoteRow } from './RemoteRow'

interface RemoteListProps {
    remotes: Remote[]
    initialIsCollapsed: boolean
    isRunning: boolean
    // The remote being fetched from, or null.
    fetchingRemoteName: string | null
    onAdd(): void
    onFetch(remoteName: string): void
    onEdit(remote: Remote): void
    onRemove(remote: Remote): void
}

export function RemoteList({
    remotes,
    initialIsCollapsed,
    isRunning,
    fetchingRemoteName,
    onAdd,
    onFetch,
    onEdit,
    onRemove
}: RemoteListProps): React.JSX.Element {
    const [isCollapsed, setIsCollapsed] = useState(initialIsCollapsed)
    // Remotes whose branches are shown. Not saved.
    const [expandedRemoteNames, setExpandedRemoteNames] = useState<string[]>([])
    const Chevron = isCollapsed ? ChevronRight : ChevronDown
    const { remoteUrlStyle, remoteUrlRules } = useSettings().settings
    const shortUrls = useMemo(() => shortRemoteUrls(remotes, remoteUrlRules), [remotes, remoteUrlRules])

    function toggle(): void {
        setIsCollapsed(!isCollapsed)
        void window.api.saveRemoteListCollapsed(!isCollapsed)
    }

    function toggleRemote(remoteName: string): void {
        setExpandedRemoteNames(
            expandedRemoteNames.includes(remoteName)
                ? expandedRemoteNames.filter((name) => name !== remoteName)
                : [...expandedRemoteNames, remoteName]
        )
    }

    return (
        <>
            <div className="flex items-center gap-2 pt-3 pr-1.5 pb-1 pl-3">
                <button
                    className="flex flex-1 cursor-pointer items-center gap-1.5 text-left text-label text-ink-2"
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={toggle}
                >
                    <Chevron className="size-4 flex-none" aria-hidden="true" />
                    Remotes
                </button>
                <button
                    className="button button-quiet min-h-6 px-1.5"
                    type="button"
                    aria-label="Add remote"
                    disabled={isRunning}
                    onClick={onAdd}
                >
                    <Plus className="size-4" aria-hidden="true" />
                    New
                </button>
            </div>
            {!isCollapsed && remotes.length === 0 && (
                <p className="py-0.5 pr-3 pl-8.5 text-small text-ink-2">No remotes</p>
            )}
            {!isCollapsed &&
                remotes.map((remote) => (
                    <RemoteRow
                        key={remote.name}
                        remote={remote}
                        shortUrl={remoteUrlStyle === 'short' ? (shortUrls.get(remote.name) ?? null) : null}
                        isExpanded={expandedRemoteNames.includes(remote.name)}
                        isFetching={fetchingRemoteName === remote.name}
                        isRunning={isRunning}
                        onToggle={() => toggleRemote(remote.name)}
                        onFetch={() => onFetch(remote.name)}
                        onEdit={() => onEdit(remote)}
                        onRemove={() => onRemove(remote)}
                    />
                ))}
        </>
    )
}
