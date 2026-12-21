import { ContextMenu as BaseContextMenu } from '@base-ui/react/context-menu'
import type { ReactElement } from 'react'
import type { PopupMenuItem } from '../popup-menu-item'
import { PopupMenuItems } from './PopupMenuItems'

interface ContextMenuProps {
    // With no items the children are shown as they are and right-clicking them does nothing.
    items: PopupMenuItem[]
    // The element that opens the menu when right-clicked, or when the menu key is pressed with it focused.
    children: ReactElement
}

export function ContextMenu({ items, children }: ContextMenuProps): React.JSX.Element {
    if (items.length === 0) return children

    return (
        <BaseContextMenu.Root>
            <BaseContextMenu.Trigger render={children} />
            <BaseContextMenu.Portal>
                <BaseContextMenu.Positioner>
                    <BaseContextMenu.Popup className="popover-card menu-popup">
                        <PopupMenuItems items={items} />
                    </BaseContextMenu.Popup>
                </BaseContextMenu.Positioner>
            </BaseContextMenu.Portal>
        </BaseContextMenu.Root>
    )
}
