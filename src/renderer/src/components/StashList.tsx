import { Archive, ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Stash } from '../../../shared/repository-types'
import { useSettings } from '../settings/settings-context'
import { groupStashes } from '../stash-groups'
import { dropAllStashesPreview } from '../stash-previews'
import { ShortcutTooltip } from './ShortcutTooltip'
import { SidebarSection } from './SidebarSection'
import { StashRow } from './StashRow'
import { RepositoryChangeButton } from './RepositoryChangeButton'

interface StashListProps {
    stashes: Stash[]
    initialIsCollapsed: boolean
    isRunning: boolean
    // Whether there is anything for git to stash.
    canStash: boolean
    onNew(): void
    onShow(stash: Stash): void
    onApply(stash: Stash): void
    onPop(stash: Stash): void
    onCreateBranch(stash: Stash): void
    onDrop(stash: Stash): void
    onDropAll(): void
}

export function StashList({
    stashes,
    initialIsCollapsed,
    isRunning,
    canStash,
    onNew,
    onShow,
    onApply,
    onPop,
    onCreateBranch,
    onDrop,
    onDropAll
}: StashListProps): React.JSX.Element {
    // Branches whose group is collapsed in the grouped list. Not saved.
    const [collapsedBranchNames, setCollapsedBranchNames] = useState<string[]>([])
    const { stashListStyle } = useSettings().settings

    function toggleGroup(branchName: string): void {
        setCollapsedBranchNames(
            collapsedBranchNames.includes(branchName)
                ? collapsedBranchNames.filter((name) => name !== branchName)
                : [...collapsedBranchNames, branchName]
        )
    }

    const stashRow = (stash: Stash, isGrouped = false): React.JSX.Element => (
        <StashRow
            key={stash.hash}
            stash={stash}
            isGrouped={isGrouped}
            isRunning={isRunning}
            onShow={() => onShow(stash)}
            onApply={() => onApply(stash)}
            onPop={() => onPop(stash)}
            onCreateBranch={() => onCreateBranch(stash)}
            onDrop={() => onDrop(stash)}
        />
    )
    const { ungrouped, groups } = groupStashes(stashes)

    return (
        <SidebarSection
            title="Stashes"
            icon={Archive}
            initialIsCollapsed={initialIsCollapsed}
            saveCollapsed={window.api.saveStashListCollapsed}
            menuItems={
                stashes.length === 0
                    ? []
                    : [
                          {
                              label: 'Drop all stashes…',
                              icon: Trash2,
                              preview: dropAllStashesPreview(),
                              disabled: isRunning,
                              onSelect: onDropAll
                          }
                      ]
            }
            actions={
                <ShortcutTooltip command="stash">
                    <RepositoryChangeButton
                        className="button button-quiet min-h-6 px-1.5"
                        aria-label="New stash"
                        disabled={!canStash || isRunning}
                        onClick={onNew}
                    >
                        <Plus className="size-4" aria-hidden="true" />
                        <span className="centered-label">New</span>
                    </RepositoryChangeButton>
                </ShortcutTooltip>
            }
        >
            {stashes.length === 0 && <p className="py-0.5 pr-3 pl-8.5 text-small text-ink-2">No stashes</p>}
            {stashListStyle === 'one-list'
                ? stashes.map((stash) => stashRow(stash))
                : [
                      ...ungrouped.map((stash) => stashRow(stash)),
                      ...groups.map((group) => {
                          const isGroupCollapsed = collapsedBranchNames.includes(group.branchName)
                          const GroupChevron = isGroupCollapsed ? ChevronRight : ChevronDown
                          return (
                              <div key={`group:${group.branchName}`}>
                                  <button
                                      className="flex min-h-7 w-full cursor-pointer items-center gap-1.5 pr-3 pl-8.5 text-left"
                                      type="button"
                                      aria-expanded={!isGroupCollapsed}
                                      onClick={() => toggleGroup(group.branchName)}
                                  >
                                      <GroupChevron className="size-4 flex-none" aria-hidden="true" />
                                      <span className="centered-label">{group.branchName}</span>
                                  </button>
                                  {!isGroupCollapsed && group.stashes.map((stash) => stashRow(stash, true))}
                              </div>
                          )
                      })
                  ]}
        </SidebarSection>
    )
}
