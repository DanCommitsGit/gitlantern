import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import type { Branch } from '../../../shared/repository-types'
import { groupBranches, orderBranches, withCurrentBranch, type BranchGroup } from '../branch-list'
import { branchMenuItems, type BranchMenu } from '../branch-menu-items'
import { useSettings } from '../settings/settings-context'
import { BranchRow, HeadLabel, SidebarRow } from './BranchRow'

interface BranchListProps {
    branches: Branch[]
    initialCollapsedGroups: string[]
    menu: BranchMenu
}

interface ShownBranch {
    branch: Branch
    label: string
    isIndented: boolean
}

function GroupHeader({
    group,
    isCollapsed,
    onToggle
}: {
    group: BranchGroup
    isCollapsed: boolean
    onToggle(): void
}): React.JSX.Element {
    const Chevron = isCollapsed ? ChevronRight : ChevronDown
    return (
        <button
            className="flex min-h-7 w-full cursor-pointer items-center gap-1.5 pr-3 pl-8.5 text-left"
            type="button"
            aria-expanded={!isCollapsed}
            onClick={onToggle}
        >
            <Chevron className="size-4 flex-none" aria-hidden="true" />
            <span className="min-w-0 truncate">{group.name}</span>
        </button>
    )
}

export function BranchList({ branches, initialCollapsedGroups, menu }: BranchListProps): React.JSX.Element {
    const { currentBranchName } = menu
    const { branchListStyle, branchOrder } = useSettings().settings
    const [collapsedGroups, setCollapsedGroups] = useState(initialCollapsedGroups)
    const [focusedBranchName, setFocusedBranchName] = useState<string | null>(null)
    const orderedBranches = orderBranches(
        withCurrentBranch(branches, currentBranchName),
        currentBranchName,
        branchOrder
    )

    function toggleGroup(groupName: string): void {
        const nextCollapsedGroups = collapsedGroups.includes(groupName)
            ? collapsedGroups.filter((name) => name !== groupName)
            : [...collapsedGroups, groupName]
        setCollapsedGroups(nextCollapsedGroups)
        void window.api.saveCollapsedBranchGroups(nextCollapsedGroups)
    }

    const { ungrouped, groups } = groupBranches(orderedBranches)
    const shownGroups = groups.map((group) => {
        const isCollapsed = collapsedGroups.includes(group.name)
        const shownBranches: ShownBranch[] = group.branches
            .filter(({ branch }) => !isCollapsed || branch.name === currentBranchName)
            .map(({ branch, label }) => ({ branch, label, isIndented: true }))
        return { group, isCollapsed, shownBranches }
    })
    const shownUngrouped: ShownBranch[] = (branchListStyle === 'one-list' ? orderedBranches : ungrouped).map(
        (branch) => ({ branch, label: branch.name, isIndented: false })
    )
    const shownNames = [
        ...shownUngrouped,
        ...(branchListStyle === 'one-list' ? [] : shownGroups.flatMap(({ shownBranches }) => shownBranches))
    ].map(({ branch }) => branch.name)
    const tabStopName =
        [focusedBranchName, currentBranchName].find((name) => name !== null && shownNames.includes(name)) ??
        shownNames[0]

    function handleRowKey(event: KeyboardEvent<HTMLDivElement>): void {
        const row = event.target as HTMLElement
        const branchName = row.dataset.branchName
        if (branchName === undefined) return
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-branch-name]')]
            rows[rows.indexOf(row) + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
        } else if (event.key === 'Enter' && branchName !== currentBranchName && !menu.isSwitching) {
            event.preventDefault()
            menu.onSwitch({ name: branchName, isRemote: false })
        } else if (event.key === 'F2') {
            event.preventDefault()
            menu.onRename(branchName)
        } else if (event.key === 'Delete' && branchName !== currentBranchName) {
            event.preventDefault()
            menu.onDelete(branchName)
        }
    }

    const branchRow = ({ branch, label, isIndented }: ShownBranch): React.JSX.Element => (
        <BranchRow
            key={branch.name}
            branch={branch}
            label={label}
            isCurrent={branch.name === currentBranchName}
            isIndented={isIndented}
            isSwitching={menu.isSwitching}
            isTabStop={branch.name === tabStopName}
            menuItems={branchMenuItems(branch.name, menu)}
            onSwitch={() => menu.onSwitch({ name: branch.name, isRemote: false })}
            onFocus={() => setFocusedBranchName(branch.name)}
        />
    )

    return (
        <div onKeyDown={handleRowKey}>
            {currentBranchName === null && (
                <SidebarRow>
                    <HeadLabel />
                    <span className="min-w-0 flex-1 truncate">Not on a branch</span>
                </SidebarRow>
            )}
            {shownUngrouped.map(branchRow)}
            {branchListStyle !== 'one-list' &&
                shownGroups.map(({ group, isCollapsed, shownBranches }) => (
                    <div key={`group:${group.name}`}>
                        <GroupHeader
                            group={group}
                            isCollapsed={isCollapsed}
                            onToggle={() => toggleGroup(group.name)}
                        />
                        {shownBranches.map(branchRow)}
                    </div>
                ))}
        </div>
    )
}
