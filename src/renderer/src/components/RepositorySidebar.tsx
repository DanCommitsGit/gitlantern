import { GitBranch, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Branch } from '../../../shared/repository-types'
import type { BranchMenu } from '../branch-menu-items'
import { BranchList } from './BranchList'
import { ShortcutTooltip } from './ShortcutTooltip'

interface RepositorySidebarProps {
    branches: Branch[]
    initialCollapsedBranchGroups: string[]
    branchMenu: BranchMenu
    onNewBranch(button: HTMLElement): void
    // The Remotes section, shown under the branches.
    remoteList: ReactNode
    // The Tags section, shown under the remotes.
    tagList: ReactNode
    // The Stashes section, shown under the tags.
    stashList: ReactNode
}

export function RepositorySidebar({
    branches,
    initialCollapsedBranchGroups,
    branchMenu,
    onNewBranch,
    remoteList,
    tagList,
    stashList
}: RepositorySidebarProps): React.JSX.Element {
    return (
        <aside className="pane flex-1 bg-sunken">
            <div className="list-scroll">
                <div className="flex items-center gap-2 pt-2 pr-1.5 pb-1 pl-3">
                    <span className="flex flex-1 items-center gap-1.5 text-label text-ink-2">
                        <GitBranch className="size-4 flex-none" aria-hidden="true" />
                        Branches
                    </span>
                    <ShortcutTooltip command="newBranch">
                        <button
                            className="button button-quiet min-h-6 px-1.5"
                            type="button"
                            aria-label="New branch"
                            disabled={branchMenu.isSwitching}
                            onClick={(event) => onNewBranch(event.currentTarget)}
                        >
                            <Plus className="size-4" aria-hidden="true" />
                            New
                        </button>
                    </ShortcutTooltip>
                </div>
                <BranchList
                    branches={branches}
                    initialCollapsedGroups={initialCollapsedBranchGroups}
                    menu={branchMenu}
                />
                {remoteList}
                {tagList}
                {stashList}
            </div>
        </aside>
    )
}
