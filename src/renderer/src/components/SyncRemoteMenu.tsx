import { Menu } from '@base-ui/react/menu'
import { ChevronDown, ChevronRight } from 'lucide-react'
import type { CommandPreview } from '../command-preview'
import type { PopupMenuItem } from '../popup-menu-item'
import { CommandControl } from './CommandControl'
import { ITEM_CLASS, PopupMenuItems } from './PopupMenuItems'
import { MenuPositioner } from './popup-positioners'

export interface SyncMenuRow {
    // The remote's name.
    label: string
    preview: CommandPreview
    onSelect(): void
}

export interface SyncMenuSummaryLine {
    name: string
    value: string
}

interface SyncRemoteMenuProps {
    // Label of the arrow button, read by screen readers and shown on hover.
    arrowLabel: string
    heading: string
    rows: SyncMenuRow[]
    isDisabled: boolean
    // A submenu above the summary, such as the one that changes where the branch pushes.
    submenu?: { title: string; items: PopupMenuItem[] }
    summaryTitle: string
    summary: SyncMenuSummaryLine[]
    isOpen: boolean
    onOpenChange(isOpen: boolean): void
    // Classes of the arrow button.
    arrowClassName: string
}

// The arrow beside a sync button and the menu it opens: one row per remote that runs the button's command against that
// remote once.
export function SyncRemoteMenu({
    arrowLabel,
    heading,
    rows,
    isDisabled,
    submenu,
    summaryTitle,
    summary,
    isOpen,
    onOpenChange,
    arrowClassName
}: SyncRemoteMenuProps): React.JSX.Element {
    return (
        <Menu.Root open={isOpen} onOpenChange={onOpenChange}>
            <Menu.Trigger
                className={arrowClassName}
                disabled={isDisabled}
                aria-label={arrowLabel}
                title={arrowLabel}
            >
                <ChevronDown className="size-4" aria-hidden="true" />
            </Menu.Trigger>
            <Menu.Portal>
                <MenuPositioner side="bottom" align="end" sideOffset={4}>
                    <Menu.Popup className="popover-card menu-popup max-w-80">
                        <Menu.Group>
                            <Menu.GroupLabel className="menu-group-label">{heading}</Menu.GroupLabel>
                            {rows.map((row) => (
                                <CommandControl
                                    key={row.label}
                                    preview={row.preview}
                                    render={
                                        <Menu.Item
                                            className={`${ITEM_CLASS} min-w-0`}
                                            disabled={isDisabled}
                                            onClick={row.onSelect}
                                        >
                                            <span className="centered-label">{row.label}</span>
                                        </Menu.Item>
                                    }
                                />
                            ))}
                        </Menu.Group>
                        <Menu.Separator className="my-1 h-px bg-line" />
                        {submenu && (
                            <PopupMenuItems
                                items={[{ label: submenu.title, preview: null, submenu: submenu.items }]}
                                submenuPopupClassName="max-w-80"
                            />
                        )}
                        <Menu.SubmenuRoot>
                            <Menu.SubmenuTrigger className={ITEM_CLASS}>
                                <span className="centered-label flex-1">{summaryTitle}</span>
                                <ChevronRight className="size-4 flex-none text-ink-3" aria-hidden="true" />
                            </Menu.SubmenuTrigger>
                            <Menu.Portal>
                                <MenuPositioner>
                                    <Menu.Popup className="popover-card menu-popup max-w-80">
                                        {summary.map((line) => (
                                            <div
                                                key={line.name}
                                                className="flex justify-between gap-4 px-2 py-1 text-small"
                                            >
                                                <span className="flex-none text-ink-3">{line.name}</span>
                                                <span className="truncate">{line.value}</span>
                                            </div>
                                        ))}
                                    </Menu.Popup>
                                </MenuPositioner>
                            </Menu.Portal>
                        </Menu.SubmenuRoot>
                    </Menu.Popup>
                </MenuPositioner>
            </Menu.Portal>
        </Menu.Root>
    )
}
