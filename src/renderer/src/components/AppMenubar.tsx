import { Menu } from '@base-ui/react/menu'
import { Menubar } from '@base-ui/react/menubar'
import { useRef } from 'react'
import {
    appMenus,
    menuEntryId,
    menuEntryText,
    TEXT_EDIT_COMMANDS,
    type MenuEntry
} from '../../../shared/app-menus'
import { shortcutText } from '../shortcut-text'
import { useMenuBarKeys } from '../use-menu-bar-keys'
import { useRunnableMenuCommands } from '../use-menu-command'
import { MenuPositioner } from './popup-positioners'

// Reload and Developer tools stay out of the title bar menus, though their shortcuts still work.
const MENUS = appMenus(window.api.platform, false)

function MenuEntryItem({
    entry,
    isEnabled,
    onChoose
}: {
    entry: MenuEntry
    isEnabled: boolean
    onChoose: (id: string) => void
}): React.JSX.Element | null {
    const id = menuEntryId(entry)
    if (entry.kind === 'separator') return <Menu.Separator className="my-1 h-px bg-line" />
    if (id === null) return null
    const { label, accelerator } = menuEntryText(entry)
    return (
        <Menu.Item
            className="menu-item justify-between gap-6 data-disabled:cursor-default data-disabled:text-ink-3"
            disabled={!isEnabled}
            onClick={() => onChoose(id)}
        >
            <span className="centered-label">{label}</span>
            {accelerator && (
                <span className="centered-label font-mono text-small text-ink-3">
                    {shortcutText(accelerator, window.api.platform)}
                </span>
            )}
        </Menu.Item>
    )
}

/** The menu names in the title bar on Windows and Linux, where the system's menu bar is hidden. */
export function AppMenubar(): React.JSX.Element {
    const runnableCommands = useRunnableMenuCommands()
    const menubarRef = useRef<HTMLDivElement>(null)
    const focusBeforeMenus = useMenuBarKeys(menubarRef)
    // Edit items such as Paste act on the focused element, so a chosen item runs once focus is back where it was.
    const chosenItemId = useRef<string | null>(null)
    const focusTarget = (): HTMLElement | null =>
        focusBeforeMenus.current?.isConnected ? focusBeforeMenus.current : null
    const finalFocus = (): HTMLElement | boolean => (chosenItemId.current !== null && focusTarget()) || true
    const runChosenItem = (isOpen: boolean): void => {
        const id = chosenItemId.current
        if (isOpen || id === null) return
        chosenItemId.current = null
        focusTarget()?.focus()
        void window.api.runMenuItem(id)
    }

    return (
        <Menubar ref={menubarRef} className="flex" aria-label="Menus">
            {MENUS.map(
                (menu) =>
                    'entries' in menu && (
                        <Menu.Root key={menu.label} onOpenChangeComplete={runChosenItem}>
                            <Menu.Trigger className="centered-text min-h-6.5 cursor-default rounded-md px-2.25 text-ink-2 hover:bg-selected hover:text-ink focus-visible:bg-selected focus-visible:text-ink data-popup-open:bg-selected data-popup-open:text-ink">
                                {menu.label}
                            </Menu.Trigger>
                            <Menu.Portal>
                                <MenuPositioner sideOffset={4} align="start">
                                    <Menu.Popup
                                        className="popover-card menu-popup min-w-56"
                                        finalFocus={finalFocus}
                                    >
                                        {menu.entries.map((entry, index) => (
                                            <MenuEntryItem
                                                key={index}
                                                entry={entry}
                                                onChoose={(id) => (chosenItemId.current = id)}
                                                isEnabled={
                                                    entry.kind !== 'command' ||
                                                    TEXT_EDIT_COMMANDS.includes(entry.command) ||
                                                    runnableCommands.includes(entry.command)
                                                }
                                            />
                                        ))}
                                    </Menu.Popup>
                                </MenuPositioner>
                            </Menu.Portal>
                        </Menu.Root>
                    )
            )}
        </Menubar>
    )
}
