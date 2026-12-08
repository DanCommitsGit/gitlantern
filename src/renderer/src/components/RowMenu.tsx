import { ContextMenu } from '@base-ui/react/context-menu'
import { Fragment, type ReactElement } from 'react'
import type { CommandPreview } from '../command-preview'
import { CommandControl } from './CommandControl'

export interface RowMenuItem {
    label: string
    // The command the item runs, shown in the command strip; null for an item that opens a dialog first.
    preview: CommandPreview | null
    disabled?: boolean
    // Draws a line above the item, unless it is the first.
    startsGroup?: boolean
    onSelect(): void
}

interface RowMenuProps {
    items: RowMenuItem[]
    // The row the menu opens on, by right-clicking it or pressing the menu key while it has focus.
    children: ReactElement
}

export function RowMenu({ items, children }: RowMenuProps): React.JSX.Element {
    return (
        <ContextMenu.Root>
            <ContextMenu.Trigger render={children} />
            <ContextMenu.Portal>
                <ContextMenu.Positioner>
                    <ContextMenu.Popup className="popover-card w-auto min-w-40 gap-0 p-1">
                        {items.map((item, index) => {
                            const menuItem = (
                                <ContextMenu.Item
                                    className="menu-item data-disabled:cursor-default data-disabled:text-ink-3"
                                    disabled={item.disabled}
                                    onClick={item.onSelect}
                                >
                                    {item.label}
                                </ContextMenu.Item>
                            )
                            return (
                                <Fragment key={item.label}>
                                    {item.startsGroup && index > 0 && (
                                        <ContextMenu.Separator className="my-1 h-px bg-line" />
                                    )}
                                    {item.preview === null ? (
                                        menuItem
                                    ) : (
                                        <CommandControl preview={item.preview} render={menuItem} />
                                    )}
                                </Fragment>
                            )
                        })}
                    </ContextMenu.Popup>
                </ContextMenu.Positioner>
            </ContextMenu.Portal>
        </ContextMenu.Root>
    )
}
