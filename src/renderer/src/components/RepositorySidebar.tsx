import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import type { SwitchTarget } from '../../../shared/git-actions'
import type { Branch } from '../../../shared/repository-types'
import { BranchList } from './BranchList'

interface RepositorySidebarProps {
    branches: Branch[]
    currentBranchName: string | null
    initialCollapsedBranchGroups: string[]
    isSwitching: boolean
    onSwitch(target: SwitchTarget): void
    onNewBranch(button: HTMLElement): void
    // The Tags section, shown under the branches.
    tagList: ReactNode
    // The Stashes section, shown under the tags.
    stashList: ReactNode
}

export function RepositorySidebar({
    branches,
    currentBranchName,
    initialCollapsedBranchGroups,
    isSwitching,
    onSwitch,
    onNewBranch,
    tagList,
    stashList
}: RepositorySidebarProps): React.JSX.Element {
    return (
        <aside className="pane w-57.5 flex-none bg-sunken">
            <div className="list-scroll">
                <div className="flex items-center gap-2 pt-2 pr-1.5 pb-1 pl-3">
                    <span className="flex-1 text-label text-ink-2">Branches</span>
                    <button
                        className="button button-quiet min-h-6 px-1.5"
                        type="button"
                        aria-label="New branch"
                        disabled={isSwitching}
                        onClick={(event) => onNewBranch(event.currentTarget)}
                    >
                        <Plus className="size-4" aria-hidden="true" />
                        New
                    </button>
                </div>
                <BranchList
                    branches={branches}
                    currentBranchName={currentBranchName}
                    initialCollapsedGroups={initialCollapsedBranchGroups}
                    isSwitching={isSwitching}
                    onSwitch={onSwitch}
                />
                {tagList}
                {stashList}
            </div>
        </aside>
    )
}
