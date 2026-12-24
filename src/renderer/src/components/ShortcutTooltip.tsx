import { Tooltip } from '@base-ui/react/tooltip'
import type { ReactElement } from 'react'
import { commandAccelerator, MENU_COMMANDS, type MenuCommand } from '../../../shared/app-menus'
import { shortcutText } from '../shortcut-text'
import { TooltipPositioner } from './popup-positioners'

/** The key that runs `command`, written the way this platform shows shortcuts, or an empty text for a command with no key. */
function commandShortcut(command: MenuCommand): string {
    const accelerator = commandAccelerator(command, window.api.platform)
    return accelerator === undefined ? '' : shortcutText(accelerator, window.api.platform)
}

/** The shortcut, in the style menus show it, for use beside a label. */
export function ShortcutText({ command }: { command: MenuCommand }): React.JSX.Element {
    return <span className="font-mono text-small text-ink-3">{commandShortcut(command)}</span>
}

/** The command's name, or `label` in its place, followed by its shortcut, as one line of hover text. */
export function ShortcutLine({
    command,
    label
}: {
    command: MenuCommand
    label?: string
}): React.JSX.Element {
    return (
        <span className="flex items-center gap-3">
            {label ?? MENU_COMMANDS[command].label.replace(/…$/, '')}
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
                <TooltipPositioner side="bottom" sideOffset={6}>
                    <Tooltip.Popup className="popover-card w-auto">
                        <ShortcutLine command={command} />
                    </Tooltip.Popup>
                </TooltipPositioner>
            </Tooltip.Portal>
        </Tooltip.Root>
    )
}
