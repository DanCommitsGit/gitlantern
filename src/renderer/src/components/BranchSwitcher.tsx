import { Autocomplete } from '@base-ui/react/autocomplete'
import { Popover } from '@base-ui/react/popover'
import { Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { SwitchTarget } from '../../../shared/git-actions'
import type { Branch, RemoteBranch } from '../../../shared/repository-types'
import { branchMenuItems, type BranchMenu } from '../branch-menu-items'
import { createBranchPreview, switchPreview } from '../branch-previews'
import { switcherGroups, type SwitcherGroup, type SwitcherItem } from '../branch-switcher-items'
import { useSetCommandPreview, type CommandPreview } from '../command-preview'
import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'
import { HighlightedText, SearchHighlight } from '../search/SearchHighlight'
import { useSearchFocus } from '../search/use-search-focus'
import { formatDateAgo } from '../time-ago'
import { RowMenu, type RowMenuItem } from './RowMenu'

function previewOf(item: SwitcherItem): CommandPreview {
    return item.kind === 'create' ? createBranchPreview(item.branchName) : switchPreview(item.target)
}

function itemKey(item: SwitcherItem): string {
    return item.kind === 'create'
        ? 'create'
        : `${item.target.isRemote ? 'remote' : 'local'}:${item.target.name}`
}

export interface SwitcherPlacement {
    // The element the switcher opens under: the sidebar's New button, or the title bar for the keyboard shortcut.
    anchor: HTMLElement | null
    align: 'start' | 'center'
}

interface BranchSwitcherProps {
    placement: SwitcherPlacement | null
    branches: Branch[]
    currentBranchName: string | null
    branchMenu: BranchMenu
    onClose(): void
    onSwitch(target: SwitchTarget): void
    onCreate(branchName: string): void
}

export function BranchSwitcher({
    placement,
    branches,
    currentBranchName,
    branchMenu,
    onClose,
    onSwitch,
    onCreate
}: BranchSwitcherProps): React.JSX.Element {
    const isOpen = placement !== null
    const [query, setQuery] = useState('')
    const [remoteBranches, setRemoteBranches] = useState<RemoteBranch[]>([])
    const [headShortHash, setHeadShortHash] = useState<string | null>(null)
    const [highlighted, setHighlighted] = useState<SwitcherItem | null>(null)
    const setStripPreview = useSetCommandPreview()
    const { isSearchFocused, focusHandlers } = useSearchFocus()
    // Memoized, because Autocomplete highlights the first item again whenever the `items` prop changes.
    const groups: SwitcherGroup[] = useMemo(
        () => switcherGroups(query, branches, remoteBranches, currentBranchName),
        [query, branches, remoteBranches, currentBranchName]
    )

    useEffect(() => {
        if (!isOpen) return
        let isCurrent = true
        window.api.readRemoteBranches().then(
            (nextRemoteBranches) => isCurrent && setRemoteBranches(nextRemoteBranches),
            (error) => raiseNotification('error', errorMessage(error))
        )
        if (currentBranchName === null) {
            window.api.readLastCommit().then(
                (lastCommit) => isCurrent && setHeadShortHash(lastCommit.shortHash),
                (error) => raiseNotification('error', errorMessage(error))
            )
        }
        return () => {
            isCurrent = false
        }
    }, [isOpen, currentBranchName])

    function close(): void {
        setQuery('')
        setStripPreview(null)
        onClose()
    }

    function pick(item: SwitcherItem): void {
        close()
        if (item.kind === 'create') onCreate(item.branchName)
        else onSwitch(item.target)
    }

    function menuItemsOf(branchName: string): RowMenuItem[] {
        return branchMenuItems(branchName, branchMenu).map((menuItem) => ({
            ...menuItem,
            onSelect: () => {
                close()
                menuItem.onSelect()
            }
        }))
    }

    const startPoint = currentBranchName ?? headShortHash ?? 'HEAD'

    return (
        <Popover.Root open={isOpen} onOpenChange={(open) => !open && close()}>
            <Popover.Portal>
                <Popover.Positioner
                    anchor={placement?.anchor}
                    side="bottom"
                    align={placement?.align ?? 'start'}
                    sideOffset={6}
                >
                    <Popover.Popup className="popover-card w-90 gap-1 p-1">
                        <Autocomplete.Root
                            inline
                            open
                            items={groups}
                            filter={null}
                            value={query}
                            onValueChange={setQuery}
                            autoHighlight="always"
                            onItemHighlighted={(item: SwitcherItem | undefined) => {
                                setHighlighted(item ?? null)
                                setStripPreview(item === undefined ? null : previewOf(item))
                            }}
                        >
                            <label className="flex flex-col gap-1 px-2 pt-1.5">
                                <span className="text-label text-ink-2">Switch or create a branch</span>
                                <Autocomplete.Input className="input font-mono" {...focusHandlers} />
                            </label>
                            <SearchHighlight query={query} mode="fuzzy" isSearchFocused={isSearchFocused}>
                                <Autocomplete.List className="max-h-80 overflow-auto">
                                    {(group: SwitcherGroup) => (
                                        <Autocomplete.Group key={group.value} items={group.items}>
                                            {group.value !== '' && (
                                                <Autocomplete.GroupLabel className="menu-group-label">
                                                    {group.value}
                                                </Autocomplete.GroupLabel>
                                            )}
                                            <Autocomplete.Collection>
                                                {(item: SwitcherItem) => {
                                                    const row = (
                                                        <Autocomplete.Item
                                                            key={itemKey(item)}
                                                            value={item}
                                                            className="menu-item"
                                                            onClick={() => pick(item)}
                                                        >
                                                            {item.kind === 'create' ? (
                                                                <>
                                                                    <Plus
                                                                        className="size-4 flex-none"
                                                                        aria-hidden="true"
                                                                    />
                                                                    <span className="min-w-0 grow truncate">
                                                                        Create branch from {startPoint}
                                                                    </span>
                                                                    <kbd className="text-small text-ink-3">
                                                                        Enter
                                                                    </kbd>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <span
                                                                        className={`min-w-0 grow truncate ${item.target.isRemote ? 'text-ink-2' : ''}`}
                                                                    >
                                                                        <HighlightedText
                                                                            text={item.target.name}
                                                                        />
                                                                    </span>
                                                                    <span className="flex-none text-small text-ink-3">
                                                                        {formatDateAgo(
                                                                            item.committedAt * 1000,
                                                                            Date.now()
                                                                        )}
                                                                    </span>
                                                                </>
                                                            )}
                                                        </Autocomplete.Item>
                                                    )
                                                    return item.kind === 'create' || item.target.isRemote ? (
                                                        row
                                                    ) : (
                                                        <RowMenu
                                                            key={itemKey(item)}
                                                            items={menuItemsOf(item.target.name)}
                                                        >
                                                            {row}
                                                        </RowMenu>
                                                    )
                                                }}
                                            </Autocomplete.Collection>
                                        </Autocomplete.Group>
                                    )}
                                </Autocomplete.List>
                            </SearchHighlight>
                        </Autocomplete.Root>
                        {highlighted !== null && (
                            <div className="border-t border-line px-2 pt-1.5 pb-1">
                                <span className="command">{previewOf(highlighted).typedCommand}</span>
                            </div>
                        )}
                    </Popover.Popup>
                </Popover.Positioner>
            </Popover.Portal>
        </Popover.Root>
    )
}
