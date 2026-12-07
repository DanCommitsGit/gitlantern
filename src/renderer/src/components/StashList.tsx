import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import type { Stash } from '../../../shared/repository-types'
import { useSettings } from '../settings/settings-context'
import { groupStashes } from '../stash-groups'
import { NewStashPopover } from './NewStashPopover'
import { StashRow } from './StashRow'

interface StashListProps {
    stashes: Stash[]
    initialIsCollapsed: boolean
    isRunning: boolean
    // Whether there is anything for git to stash.
    canStash: boolean
    onStash(message: string, includeUntracked: boolean): void
    onShow(stash: Stash): void
    onApply(stash: Stash): void
    onPop(stash: Stash): void
    onCreateBranch(stash: Stash): void
    onDrop(stash: Stash): void
}

export function StashList({
    stashes,
    initialIsCollapsed,
    isRunning,
    canStash,
    onStash,
    onShow,
    onApply,
    onPop,
    onCreateBranch,
    onDrop
}: StashListProps): React.JSX.Element {
    const [isCollapsed, setIsCollapsed] = useState(initialIsCollapsed)
    // Branches whose group is collapsed in the grouped list. Not saved.
    const [collapsedBranchNames, setCollapsedBranchNames] = useState<string[]>([])
    const { stashListStyle } = useSettings().settings
    const Chevron = isCollapsed ? ChevronRight : ChevronDown

    function toggle(): void {
        setIsCollapsed(!isCollapsed)
        void window.api.saveStashListCollapsed(!isCollapsed)
    }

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
        <>
            <div className="flex items-center gap-2 pt-3 pr-1.5 pb-1 pl-3">
                <button
                    className="flex flex-1 cursor-pointer items-center gap-1.5 text-left text-label text-ink-2"
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={toggle}
                >
                    <Chevron className="size-4 flex-none" aria-hidden="true" />
                    Stashes
                </button>
                <NewStashPopover canStash={canStash} isRunning={isRunning} onStash={onStash} />
            </div>
            {!isCollapsed && stashes.length === 0 && (
                <p className="py-0.5 pr-3 pl-8.5 text-small text-ink-2">No stashes</p>
            )}
            {!isCollapsed &&
                (stashListStyle === 'one-list'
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
                                          <span className="min-w-0 truncate">{group.branchName}</span>
                                      </button>
                                      {!isGroupCollapsed &&
                                          group.stashes.map((stash) => stashRow(stash, true))}
                                  </div>
                              )
                          })
                      ])}
        </>
    )
}
