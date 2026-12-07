import { ContextMenu } from '@base-ui/react/context-menu'
import { ChevronRight } from 'lucide-react'
import { Fragment, type ReactElement } from 'react'
import type { CommandPreview } from '../command-preview'
import { CommandControl } from './CommandControl'
import { TextTooltip } from './TextTooltip'

export interface RowMenuItem {
    label: string
    // The command the item runs, shown in the command strip; null for an item that opens a dialog first.
    preview: CommandPreview | null
    disabled?: boolean
    // Draws a line above the item, unless it is the first.
    startsGroup?: boolean
    // Shown to the right of the item on hover or highlight, inside its command card when that setting is on.
    tooltip?: string
    // Shows the label in the code font, for literal text such as a path.
    isCode?: boolean
    // Items of a menu that opens beside this item. An item with a submenu has no onSelect.
    submenu?: RowMenuItem[]
    onSelect?(): void
}

interface RowMenuProps {
    items: RowMenuItem[]
    // The row the menu opens on, by right-clicking it or pressing the menu key while it has focus.
    children: ReactElement
}

const ITEM_CLASS = 'menu-item data-disabled:cursor-default data-disabled:text-ink-3'

function MenuItems({ items }: { items: RowMenuItem[] }): React.JSX.Element {
    return (
        <>
            {items.map((item, index) => {
                const label = item.isCode ? (
                    <span className="font-mono text-code">{item.label}</span>
                ) : (
                    item.label
                )
                let menuItem = item.submenu ? (
                    <ContextMenu.SubmenuRoot>
                        <ContextMenu.SubmenuTrigger className={ITEM_CLASS} disabled={item.disabled}>
                            <span className="flex-1">{label}</span>
                            <ChevronRight className="size-4 flex-none text-ink-3" />
                        </ContextMenu.SubmenuTrigger>
                        <ContextMenu.Portal>
                            <ContextMenu.Positioner>
                                <ContextMenu.Popup className="popover-card w-auto min-w-40 gap-0 p-1">
                                    <MenuItems items={item.submenu} />
                                </ContextMenu.Popup>
                            </ContextMenu.Positioner>
                        </ContextMenu.Portal>
                    </ContextMenu.SubmenuRoot>
                ) : (
                    <ContextMenu.Item className={ITEM_CLASS} disabled={item.disabled} onClick={item.onSelect}>
                        {label}
                    </ContextMenu.Item>
                )
                if (item.preview !== null) {
                    menuItem = <CommandControl preview={item.preview} render={menuItem} note={item.tooltip} />
                } else if (item.tooltip !== undefined) {
                    // Beside the item, so the text doesn't cover the item above.
                    menuItem = (
                        <TextTooltip text={item.tooltip} side="right">
                            {menuItem}
                        </TextTooltip>
                    )
                }
                return (
                    <Fragment key={item.label}>
                        {item.startsGroup && index > 0 && (
                            <ContextMenu.Separator className="my-1 h-px bg-line" />
                        )}
                        {menuItem}
                    </Fragment>
                )
            })}
        </>
    )
}

export function RowMenu({ items, children }: RowMenuProps): React.JSX.Element {
    return (
        <ContextMenu.Root>
            <ContextMenu.Trigger render={children} />
            <ContextMenu.Portal>
                <ContextMenu.Positioner>
                    <ContextMenu.Popup className="popover-card w-auto min-w-40 gap-0 p-1">
                        <MenuItems items={items} />
                    </ContextMenu.Popup>
                </ContextMenu.Positioner>
            </ContextMenu.Portal>
        </ContextMenu.Root>
    )
}
