import type { LucideIcon } from 'lucide-react'
import type { CommandPreview } from './command-preview'

// An entry in a ContextMenu or a ButtonMenu.
export interface PopupMenuItem {
    label: string
    icon?: LucideIcon
    // The command the item runs, shown in the command strip; null when there is none to show.
    preview: CommandPreview | null
    disabled?: boolean
    // The key that does the same while the menu is closed, shown after the label.
    shortcut?: string
    // Draws a line above the item, unless it is the first.
    startsGroup?: boolean
    // Text shown to the right of the item on hover or highlight. With a preview and command cards turned on, it
    // appears inside the card.
    tooltip?: string
    // Shows the label in the code font, for literal text such as a path.
    isCode?: boolean
    // A second line under the label, in the code font.
    detail?: string
    // Draws a tick before the label when true and an empty space of the same width when false. Leave it out in
    // a menu with no ticks. In a menu with any tick, set it to true or false on every item so the labels line up.
    isChecked?: boolean
    // Leaves the menu open after the item is chosen, for items that toggle.
    keepsMenuOpen?: boolean
    // Items of a menu that opens beside this item. onSelect is ignored on an item with a submenu.
    submenu?: PopupMenuItem[]
    onSelect?(): void
}

// The classes of a menu popup, with any extra classes such as a maximum width.
export function popupClassNameOf(extraClassName: string | undefined): string {
    return extraClassName ? `popover-card menu-popup ${extraClassName}` : 'popover-card menu-popup'
}
