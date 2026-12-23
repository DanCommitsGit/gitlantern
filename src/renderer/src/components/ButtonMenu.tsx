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
    // Where focus goes when the menu closes; see Base UI's `finalFocus`.
    finalFocus?: ComponentProps<typeof Menu.Popup>['finalFocus']
    // Names the button when its content doesn't.
    buttonLabel?: string
    disabled?: boolean
}

// A button that opens a menu on a click.
export function ButtonMenu({
    items,
    children,
    buttonClassName,
    side,
    align,
    popupClassName,
    finalFocus,
    buttonLabel,
    disabled
}: ButtonMenuProps): React.JSX.Element {
    return (
        <Menu.Root>
            <Menu.Trigger className={buttonClassName} aria-label={buttonLabel} disabled={disabled}>
                {children}
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Positioner side={side} align={align} sideOffset={4}>
                    <Menu.Popup className={popupClassNameOf(popupClassName)} finalFocus={finalFocus}>
                        <PopupMenuItems items={items} submenuPopupClassName={popupClassName} />
                    </Menu.Popup>
                </Menu.Positioner>
            </Menu.Portal>
        </Menu.Root>
    )
}
