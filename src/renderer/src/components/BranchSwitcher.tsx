import { Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { SwitchTarget } from '../../../shared/git-actions'
import type { Branch, RemoteBranch } from '../../../shared/repository-types'
import { comparisonTabPreview, comparisonTabs } from '../branch-comparison-tabs'
import { currentBranchLabel } from '../branch-join-text'
import { branchMenuItems, type BranchMenu } from '../branch-menu-items'
import { createBranchPreview, switchPreview } from '../branch-previews'
import { switcherGroups, type SwitcherGroup, type SwitcherItem } from '../branch-switcher-items'
import { useSetCommandPreview, type CommandPreview } from '../command-preview'
import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'
import { HighlightedText } from '../search/SearchHighlight'
import { useSettings } from '../settings/settings-context'
import { RelativeTime } from './RelativeTime'
import { ContextMenu } from './ContextMenu'
import { RefPicker, type RefPickerPlacement } from './RefPicker'
import type { PopupMenuItem } from '../popup-menu-item'

function itemKey(item: SwitcherItem): string {
    return item.kind === 'create'
        ? 'create'
        : `${item.target.isRemote ? 'remote' : 'local'}:${item.target.name}`
}

export interface SwitcherPlacement extends RefPickerPlacement {
    // The anchor is the button that opened the switcher, or the toolbar when it was opened from a menu or shortcut.
    // Picking a branch compares the current branch with it instead of switching to it. Switching is the default.
    purpose?: 'switch' | 'compare'
}

interface BranchSwitcherProps {
    placement: SwitcherPlacement | null
    branches: Branch[]
    currentBranchName: string | null
    branchMenu: BranchMenu
    onClose(): void
    onSwitch(target: SwitchTarget): void
    onCreate(branchName: string): void
    onCompare(target: SwitchTarget): void
}

export function BranchSwitcher({
    placement,
    branches,
    currentBranchName,
    branchMenu,
    onClose,
    onSwitch,
    onCreate,
    onCompare
}: BranchSwitcherProps): React.JSX.Element {
    const isOpen = placement !== null
    const purpose = placement?.purpose ?? 'switch'
    const isComparing = purpose === 'compare'
    const baseName = currentBranchLabel(currentBranchName)
    const { comparedCommitsStyle } = useSettings().settings
    const [query, setQuery] = useState('')
    const [remoteBranches, setRemoteBranches] = useState<RemoteBranch[]>([])
    const [headShortHash, setHeadShortHash] = useState<string | null>(null)
    const setStripPreview = useSetCommandPreview()
    // Memoized, because Autocomplete highlights the first item again whenever the `items` prop changes.
    const groups: SwitcherGroup[] = useMemo(
        () => switcherGroups(query, branches, remoteBranches, currentBranchName, purpose),
        [query, branches, remoteBranches, currentBranchName, purpose]
    )

    function previewOf(item: SwitcherItem): CommandPreview {
        if (item.kind === 'create') return createBranchPreview(item.branchName)
        if (!isComparing) return switchPreview(item.target)
        return comparisonTabPreview(comparisonTabs(comparedCommitsStyle)[0], {
            baseName,
            branchName: item.target.name
        })
    }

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
        else if (isComparing) onCompare(item.target)
        else onSwitch(item.target)
    }

    function closingAfter(menuItems: PopupMenuItem[]): PopupMenuItem[] {
        return menuItems.map((menuItem) => ({
            ...menuItem,
            ...(menuItem.submenu ? { submenu: closingAfter(menuItem.submenu) } : {}),
            onSelect: () => {
                close()
                menuItem.onSelect?.()
            }
        }))
    }

    function menuItemsOf(branchName: string): PopupMenuItem[] {
        return closingAfter(branchMenuItems(branchName, branchMenu))
    }

    const startPoint = currentBranchName ?? headShortHash ?? 'HEAD'

    return (
        <RefPicker
            placement={placement}
            label={isComparing ? `Compare ${baseName} with` : 'Switch or create a branch'}
            query={query}
            onQueryChange={setQuery}
            groups={groups}
            keyOf={itemKey}
            previewOf={previewOf}
            onPick={pick}
            onClose={close}
            wrapItem={(item, row, key) =>
                item.kind === 'create' || item.target.isRemote ? (
                    row
                ) : (
                    <ContextMenu key={key} items={menuItemsOf(item.target.name)}>
                        {row}
                    </ContextMenu>
                )
            }
            renderItem={(item) =>
                item.kind === 'create' ? (
                    <>
                        <Plus className="size-4 flex-none" aria-hidden="true" />
                        <span className="centered-label grow">Create branch from {startPoint}</span>
                        <kbd className="centered-label text-small text-ink-3">Enter</kbd>
                    </>
                ) : (
                    <>
                        <span className={`centered-label grow ${item.target.isRemote ? 'text-ink-2' : ''}`}>
                            <HighlightedText text={item.target.name} />
                        </span>
                        <RelativeTime
                            className="centered-label -my-1 flex-none py-1 text-small text-ink-3"
                            timestamp={item.committedAt * 1000}
                            now={Date.now()}
                        />
                    </>
                )
            }
        />
    )
}
