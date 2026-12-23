import { GitBranch, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Branch } from '../../../shared/repository-types'
import type { BranchMenu } from '../branch-menu-items'
import { BranchList } from './BranchList'
import { ShortcutTooltip } from './ShortcutTooltip'
import { SidebarSection } from './SidebarSection'
import { RepositoryChangeButton } from './RepositoryChangeButton'

interface RepositorySidebarProps {
    branches: Branch[]
    initialIsCollapsed: boolean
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
    initialIsCollapsed,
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
                <SidebarSection
                    title="Branches"
                    icon={GitBranch}
                    initialIsCollapsed={initialIsCollapsed}
                    saveCollapsed={window.api.saveBranchListCollapsed}
                    actions={
                        <ShortcutTooltip command="newBranch">
                            <RepositoryChangeButton
                                className="button button-quiet min-h-6 px-1.5"
                                aria-label="New branch"
                                disabled={branchMenu.isSwitching}
                                onClick={(event) => onNewBranch(event.currentTarget)}
                            >
                                <Plus className="size-4" aria-hidden="true" />
                                <span className="centered-label">New</span>
                            </RepositoryChangeButton>
                        </ShortcutTooltip>
                    }
                >
                    <BranchList
                        branches={branches}
                        initialCollapsedGroups={initialCollapsedBranchGroups}
                        menu={branchMenu}
                    />
                </SidebarSection>
                {remoteList}
                {tagList}
                {stashList}
            </div>
        </aside>
    )
}
