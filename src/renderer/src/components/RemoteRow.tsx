import { ArrowUp, ChevronDown, ChevronRight, Copy, Pencil, RefreshCw, Trash2 } from 'lucide-react'
import type { Remote } from '../../../shared/repository-types'
import { withoutUrlCredentials } from '../../../shared/url-credentials'
import { copyText } from '../clipboard'
import {
    editRemotePreview,
    fetchRemotePreview,
    pushAllBranchesPreview,
    removeRemotePreview
} from '../remote-previews'
import { ContextMenu } from './ContextMenu'
import type { PopupMenuItem } from '../popup-menu-item'
import { TextTooltip } from './TextTooltip'

interface RemoteRowProps {
    remote: Remote
    // Shown in place of the URL, or null to show the URL.
    shortUrl: string | null
    isExpanded: boolean
    isFetching: boolean
    isRunning: boolean
    // Whether remote.pushDefault names this remote.
    isPushDefault: boolean
    onToggle(): void
    onFetch(): void
    // Sets remote.pushDefault to this remote, or removes it when this remote already is the one.
    onTogglePushDefault(): void
    onEdit(): void
    onRemove(): void
}

export function RemoteRow({
    remote,
    shortUrl,
    isExpanded,
    isFetching,
    isRunning,
    isPushDefault,
    onToggle,
    onFetch,
    onTogglePushDefault,
    onEdit,
    onRemove
}: RemoteRowProps): React.JSX.Element {
    const shownUrl = withoutUrlCredentials(remote.url)
    const Chevron = isExpanded ? ChevronDown : ChevronRight
    const menuItems: PopupMenuItem[] = [
        {
            label: 'Fetch',
            icon: RefreshCw,
            preview: fetchRemotePreview(remote.name),
            isChecked: false,
            disabled: isRunning,
            onSelect: onFetch
        },
        {
            label: 'Push all branches here',
            icon: ArrowUp,
            preview: pushAllBranchesPreview(remote.name, isPushDefault),
            isChecked: isPushDefault,
            disabled: isRunning,
            onSelect: onTogglePushDefault
        },
        {
            label: 'Copy URL',
            icon: Copy,
            preview: null,
            isChecked: false,
            onSelect: () => copyText(remote.url, shownUrl)
        },
        {
            label: 'Edit…',
            icon: Pencil,
            preview: editRemotePreview(remote),
            isChecked: false,
            disabled: isRunning,
            onSelect: onEdit
        },
        {
            label: 'Remove…',
            icon: Trash2,
            preview: removeRemotePreview(remote.name),
            isChecked: false,
            disabled: isRunning,
            onSelect: onRemove
        }
    ]

    return (
        <>
            <ContextMenu items={menuItems}>
                <div className="py-0.5 pr-3 pl-8.5 whitespace-nowrap">
                    <button
                        className="flex min-h-[1lh] w-full min-w-0 cursor-pointer items-center gap-1.5 text-left"
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={onToggle}
                    >
                        <Chevron className="size-4 flex-none" aria-hidden="true" />
                        <span className="centered-label">{remote.name}</span>
                    </button>
                    {isFetching ? (
                        <span className="block truncate pl-5.5 text-small text-ink-2">Fetching…</span>
                    ) : (
                        <TextTooltip text={shownUrl}>
                            <span
                                className="block cursor-help truncate pl-5.5 font-mono text-small text-ink-2"
                                tabIndex={0}
                            >
                                {shortUrl ?? shownUrl.replace(/^https:\/\//, '')}
                            </span>
                        </TextTooltip>
                    )}
                </div>
            </ContextMenu>
            {isExpanded && remote.branches.length === 0 && (
                <p className="py-0.5 pr-3 pl-14 text-small text-ink-2">No remote branches</p>
            )}
            {isExpanded &&
                remote.branches.map((branch) => (
                    <div key={branch.name} className="flex min-h-7 items-center py-0.5 pr-3 pl-14">
                        <span className="min-w-0 truncate">{branch.name.slice(remote.name.length + 1)}</span>
                    </div>
                ))}
        </>
    )
}
