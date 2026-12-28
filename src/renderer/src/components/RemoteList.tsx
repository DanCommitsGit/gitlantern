import { Cloud, Plus } from 'lucide-react'
import { useContext, useMemo, useState } from 'react'
import type { Remote } from '../../../shared/repository-types'
import { addRemoteAction } from '../command-search/repository-actions'
import { useSearchActions } from '../command-search/use-search-actions'
import { RepositoryLockContext } from '../repository-lock'
import { shortRemoteUrls } from '../remote-urls/short-remote-urls'
import { remoteWebPage } from '../remote-urls/web-page'
import { useSettings } from '../settings/settings-context'
import { useMenuCommand } from '../use-menu-command'
import { RemoteRow } from './RemoteRow'
import { SidebarSection } from './SidebarSection'
import { RepositoryChangeButton } from './RepositoryChangeButton'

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
    // Remotes whose branches are shown. Not saved.
    const [expandedRemoteNames, setExpandedRemoteNames] = useState<string[]>([])
    const { remoteUrlStyle, remoteUrlRules } = useSettings().settings
    const shortUrls = useMemo(() => shortRemoteUrls(remotes, remoteUrlRules), [remotes, remoteUrlRules])

    const lockReason = useContext(RepositoryLockContext)
    useSearchActions([addRemoteAction(isRunning, lockReason, onAdd)])
    useMenuCommand('addRemote', isRunning || lockReason !== null ? null : onAdd)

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
                <RepositoryChangeButton
                    className="button button-quiet min-h-6 px-1.5"
                    aria-label="Add remote"
                    disabled={isRunning}
                    onClick={onAdd}
                >
                    <Plus className="size-4" aria-hidden="true" />
                    <span className="centered-label">New</span>
                </RepositoryChangeButton>
            }
        >
            {remotes.length === 0 && <p className="py-0.5 pr-3 pl-8.5 text-small text-ink-2">No remotes</p>}
            {remotes.map((remote) => (
                <RemoteRow
                    key={remote.name}
                    remote={remote}
                    shortUrl={remoteUrlStyle === 'short' ? (shortUrls.get(remote.name) ?? null) : null}
                    webPage={remoteWebPage(remote, remoteUrlRules)}
                    isExpanded={expandedRemoteNames.includes(remote.name)}
                    isFetching={fetchingRemoteName === remote.name}
                    isRunning={isRunning}
                    onToggle={() => toggleRemote(remote.name)}
                    onFetch={() => onFetch(remote.name)}
                    onEdit={() => onEdit(remote)}
                    onRemove={() => onRemove(remote)}
                />
            ))}
        </SidebarSection>
    )
}
