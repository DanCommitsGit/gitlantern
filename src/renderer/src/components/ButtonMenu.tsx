import { Menu } from '@base-ui/react/menu'
import type { ComponentProps, ReactNode } from 'react'
import { popupClassNameOf, type PopupMenuItem } from '../popup-menu-item'
import { PopupMenuItems } from './PopupMenuItems'

interface ButtonMenuProps {
    items: PopupMenuItem[]
    // The button's content.
    children: ReactNode
    buttonClassName: string
    side: ComponentProps<typeof Menu.Positioner>['side']
    align: ComponentProps<typeof Menu.Positioner>['align']
    // Classes added to the popup and to the popups of the menu's submenus, such as a maximum width.
    popupClassName?: string
}

// A button that opens a menu on a click.
export function ButtonMenu({
    items,
    children,
    buttonClassName,
    side,
    align,
    popupClassName
}: ButtonMenuProps): React.JSX.Element {
    return (
        <Menu.Root>
            <Menu.Trigger className={buttonClassName}>{children}</Menu.Trigger>
            <Menu.Portal>
                <Menu.Positioner side={side} align={align} sideOffset={4}>
                    <Menu.Popup className={popupClassNameOf(popupClassName)}>
                        <PopupMenuItems items={items} submenuPopupClassName={popupClassName} />
                    </Menu.Popup>
                </Menu.Positioner>
            </Menu.Portal>
        </Menu.Root>
    )
}
