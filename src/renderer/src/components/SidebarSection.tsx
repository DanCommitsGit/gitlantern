import { ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { PopupMenuItem } from '../popup-menu-item'
import { ContextMenu } from './ContextMenu'

interface SidebarSectionProps {
    title: string
    icon: LucideIcon
    initialIsCollapsed: boolean
    // Saves whether the section is collapsed, for the next time the repository opens.
    saveCollapsed(isCollapsed: boolean): Promise<void>
    // The buttons at the right end of the heading, such as New.
    actions: ReactNode
    // The heading's right-click menu.
    menuItems?: PopupMenuItem[]
    // Shown while the section is expanded.
    children: ReactNode
}

/** A collapsible section of the repository sidebar, such as Branches, Remotes, Tags or Stashes. */
export function SidebarSection({
    title,
    icon: Icon,
    initialIsCollapsed,
    saveCollapsed,
    actions,
    menuItems = [],
    children
}: SidebarSectionProps): React.JSX.Element {
    const [isCollapsed, setIsCollapsed] = useState(initialIsCollapsed)
    const Chevron = isCollapsed ? ChevronRight : ChevronDown

    function toggle(): void {
        setIsCollapsed(!isCollapsed)
        void saveCollapsed(!isCollapsed)
    }

    return (
        <>
            <ContextMenu items={menuItems}>
                <div className="flex items-center gap-2 pt-3 pr-1.5 pb-1 pl-3 first:pt-2">
                    <button
                        className="flex min-h-[1lh] flex-1 cursor-pointer items-center gap-1.5 text-left text-label text-ink-2"
                        type="button"
                        aria-expanded={!isCollapsed}
                        onClick={toggle}
                    >
                        <Chevron className="size-4 flex-none" aria-hidden="true" />
                        <Icon className="size-4 flex-none" aria-hidden="true" />
                        <span className="centered-label">{title}</span>
                    </button>
                    {actions}
                </div>
            </ContextMenu>
            {!isCollapsed && children}
        </>
    )
}
