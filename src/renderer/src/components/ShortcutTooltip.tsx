import { Tooltip } from '@base-ui/react/tooltip'
import type { ReactElement } from 'react'
import { MENU_COMMANDS, type MenuCommand } from '../../../shared/app-menus'
import { shortcutText } from '../shortcut-text'

/** The key that runs `command`, written the way this platform shows shortcuts. */
function commandShortcut(command: MenuCommand): string {
    return shortcutText(MENU_COMMANDS[command].accelerator, window.api.platform)
}

/** The shortcut, in the style menus show it, for use beside a label. */
export function ShortcutText({ command }: { command: MenuCommand }): React.JSX.Element {
    return <span className="font-mono text-small text-ink-3">{commandShortcut(command)}</span>
}

/** The command's name followed by its shortcut, as one line of hover text. */
export function ShortcutLine({ command }: { command: MenuCommand }): React.JSX.Element {
    return (
        <span className="flex items-center gap-3">
            {MENU_COMMANDS[command].label.replace(/…$/, '')}
            <ShortcutText command={command} />
        </span>
    )
}

interface ShortcutTooltipProps {
    command: MenuCommand
    // The button the tooltip describes.
    children: ReactElement
}

/** Shows the name and key of the menu command that `children` also runs. */
export function ShortcutTooltip({ command, children }: ShortcutTooltipProps): React.JSX.Element {
    return (
        <Tooltip.Root>
            <Tooltip.Trigger render={children} />
            <Tooltip.Portal>
                <Tooltip.Positioner side="bottom" sideOffset={6}>
                    <Tooltip.Popup className="popover-card w-auto">
                        <ShortcutLine command={command} />
                    </Tooltip.Popup>
                </Tooltip.Positioner>
            </Tooltip.Portal>
        </Tooltip.Root>
    )
}
