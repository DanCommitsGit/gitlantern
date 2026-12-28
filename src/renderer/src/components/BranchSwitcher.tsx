import { Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { SwitchTarget } from '../../../shared/git-actions'
import type { Branch, RemoteBranch } from '../../../shared/repository-types'
import { comparisonTabPreview, comparisonTabs } from '../branch-comparison-tabs'
import { branchJoinItems } from '../branch-join-menu'
import { currentBranchLabel } from '../branch-join-text'
import { branchMenuItems, deleteBranchItem, renameBranchItem, type BranchMenu } from '../branch-menu-items'
import { createBranchPreview, switchPreview } from '../branch-previews'
import {
    switcherGroups,
    type SwitcherGroup,
    type SwitcherItem,
    type SwitcherPurpose
} from '../branch-switcher-items'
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
    // Switching is the default.
    purpose?: SwitcherPurpose
}

const PICKER_LABELS: Record<SwitcherPurpose, (currentName: string) => string> = {
    switch: () => 'Switch or create a branch',
    compare: (currentName) => `Compare ${currentName} with`,
    merge: (currentName) => `Merge into ${currentName}`,
    squash: (currentName) => `Squash into ${currentName}`,
    rebase: (currentName) => `Rebase ${currentName} onto`,
    rename: () => 'Branch to rename',
    delete: () => 'Branch to delete'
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

    // The branch's right-click item for a purpose that acts on the branch.
    function actionOn(
        target: SwitchTarget,
        action: Exclude<SwitcherPurpose, 'switch' | 'compare'>
    ): PopupMenuItem {
        if (action === 'rename') return renameBranchItem(target.name, branchMenu)
        if (action === 'delete') return deleteBranchItem(target.name, branchMenu)
        return branchJoinItems(target.name, branchMenu)[action]
    }

    function previewOf(item: SwitcherItem): CommandPreview | null {
        if (item.kind === 'create') return createBranchPreview(item.branchName)
        if (purpose === 'switch') return switchPreview(item.target)
        if (purpose !== 'compare') return actionOn(item.target, purpose).preview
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
        else if (purpose === 'switch') onSwitch(item.target)
        else if (purpose === 'compare') onCompare(item.target)
        else {
            const action = actionOn(item.target, purpose)
            // Something may have started, such as a rebase, since the list opened.
            if (!action.disabled) action.onSelect?.()
        }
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
            label={PICKER_LABELS[purpose](baseName)}
            // Switching offers to create a name no local branch has.
            emptyText={purpose === 'switch' ? undefined : 'No matches'}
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
