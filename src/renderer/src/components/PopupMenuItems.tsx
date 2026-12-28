import { Menu } from '@base-ui/react/menu'
import { Check, ChevronRight } from 'lucide-react'
import { Fragment } from 'react'
import { popupClassNameOf, type PopupMenuItem } from '../popup-menu-item'
import { useLockReason } from '../repository-lock'
import { CommandControl } from './CommandControl'
import { TextTooltip } from './TextTooltip'
import { MenuPositioner } from './popup-positioners'

export const ITEM_CLASS = 'menu-item data-disabled:cursor-default data-disabled:text-ink-3'

function ItemContent({ item }: { item: PopupMenuItem }): React.JSX.Element {
    const Icon = item.icon
    return (
        <>
            {item.isChecked !== undefined && (
                <span className="flex size-4 flex-none items-center">
                    <Menu.CheckboxItemIndicator>
                        <Check className="size-4" aria-hidden="true" />
                    </Menu.CheckboxItemIndicator>
                </span>
            )}
            {Icon && <Icon className="size-4 flex-none" aria-hidden="true" />}
            {item.detail === undefined ? (
                <span className={item.isCode ? 'centered-label font-mono text-code' : 'centered-label'}>
                    {item.label}
                </span>
            ) : (
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate font-semibold">{item.label}</span>
                    <span className="truncate font-mono text-small text-ink-3">{item.detail}</span>
                </span>
            )}
            {item.shortcut !== undefined && (
                <span className="centered-label ml-auto pl-4 font-mono text-small text-ink-3">
                    {item.shortcut}
                </span>
            )}
        </>
    )
}

interface PopupMenuItemsProps {
    items: PopupMenuItem[]
    // Classes added to the popups of submenus, such as a maximum width.
    submenuPopupClassName?: string
}

function MenuEntry({
    item,
    submenuPopupClassName
}: {
    item: PopupMenuItem
    submenuPopupClassName?: string
}): React.JSX.Element {
    const lockReason = useLockReason(item.preview?.typedCommand ?? null)
    const disabled = item.disabled || lockReason !== null
    let entry: React.JSX.Element
    if (item.submenu) {
        entry = (
            <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger className={ITEM_CLASS} disabled={item.disabled}>
                    <span className="flex flex-1 items-center gap-2">
                        <ItemContent item={item} />
                    </span>
                    <ChevronRight className="size-4 flex-none text-ink-3" />
                </Menu.SubmenuTrigger>
                <Menu.Portal>
                    <MenuPositioner>
                        <Menu.Popup className={popupClassNameOf(submenuPopupClassName)}>
                            <PopupMenuItems
                                items={item.submenu}
                                submenuPopupClassName={submenuPopupClassName}
                            />
                        </Menu.Popup>
                    </MenuPositioner>
                </Menu.Portal>
            </Menu.SubmenuRoot>
        )
    } else if (item.isChecked === undefined) {
        entry = (
            <Menu.Item
                className={ITEM_CLASS}
                disabled={disabled}
                closeOnClick={!item.keepsMenuOpen}
                onClick={item.onSelect}
            >
                <ItemContent item={item} />
            </Menu.Item>
        )
    } else {
        entry = (
            <Menu.CheckboxItem
                className={ITEM_CLASS}
                checked={item.isChecked}
                disabled={disabled}
                closeOnClick={!item.keepsMenuOpen}
                onClick={item.onSelect}
            >
                <ItemContent item={item} />
            </Menu.CheckboxItem>
        )
    }

    if (item.preview !== null) {
        return <CommandControl preview={item.preview} render={entry} note={item.tooltip} />
    }
    if (item.tooltip !== undefined) {
        // Beside the item, so the text doesn't cover the item above.
        return (
            <TextTooltip text={item.tooltip} side="right">
                {entry}
            </TextTooltip>
        )
    }
    return entry
}

// The items of a menu popup, including their submenus.
export function PopupMenuItems({ items, submenuPopupClassName }: PopupMenuItemsProps): React.JSX.Element {
    return (
        <>
            {items.map((item, index) => (
                // Items are rebuilt on every render and hold no state, so the position identifies them.
                <Fragment key={index}>
                    {item.startsGroup && index > 0 && <Menu.Separator className="my-1 h-px bg-line" />}
                    <MenuEntry item={item} submenuPopupClassName={submenuPopupClassName} />
                </Fragment>
            ))}
        </>
    )
}
