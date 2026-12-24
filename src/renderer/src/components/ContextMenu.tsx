import { ContextMenu as BaseContextMenu } from '@base-ui/react/context-menu'
import type { ComponentProps, ReactElement } from 'react'
import type { PopupMenuItem } from '../popup-menu-item'
import { PopupMenuItems } from './PopupMenuItems'
import { ContextMenuPositioner } from './popup-positioners'

interface ContextMenuProps {
    // With no items the children are shown as they are and right-clicking them does nothing.
    items: PopupMenuItem[]
    // The element that opens the menu when right-clicked, or when the menu key is pressed with it focused.
    children: ReactElement
    onOpen?(): void
    // Where focus goes when the menu closes; see Base UI's `finalFocus`.
    finalFocus?: ComponentProps<typeof BaseContextMenu.Popup>['finalFocus']
}

export function ContextMenu({ items, children, onOpen, finalFocus }: ContextMenuProps): React.JSX.Element {
    if (items.length === 0) return children

    return (
        <BaseContextMenu.Root onOpenChange={(open) => open && onOpen?.()}>
            <BaseContextMenu.Trigger render={children} />
            <BaseContextMenu.Portal>
                <ContextMenuPositioner>
                    <BaseContextMenu.Popup className="popover-card menu-popup" finalFocus={finalFocus}>
                        <PopupMenuItems items={items} />
                    </BaseContextMenu.Popup>
                </ContextMenuPositioner>
            </BaseContextMenu.Portal>
        </BaseContextMenu.Root>
    )
}
