import { Tooltip } from '@base-ui/react/tooltip'
import type { MenuCommand } from '../../../shared/app-menus'
import { cloneElement, type HTMLAttributes, type MouseEvent, type ReactElement } from 'react'
import { useSetCommandPreview, type CommandPreview } from '../command-preview'
import { useLockReason } from '../repository-lock'
import { useSettings } from '../settings/settings-context'
import { ShortcutLine, ShortcutText } from './ShortcutTooltip'
import { TooltipPositioner } from './popup-positioners'

interface CommandControlProps {
    preview: CommandPreview
    render: ReactElement<HTMLAttributes<HTMLElement>>
    // Shown on hover even when the command card setting is off, and in the card when it is on. A card with a note
    // goes to the right of the control, so in a menu it doesn't cover the next item.
    note?: string
    // The menu command this control also runs. Its shortcut is shown on hover.
    menuCommand?: MenuCommand
    // Shown on hover beside the shortcut in place of the menu command's name.
    label?: string
}

// Shows a control's command in the strip, and in a card when that setting is on.
export function CommandControl({
    preview,
    render,
    note,
    menuCommand,
    label
}: CommandControlProps): React.JSX.Element {
    const setPreview = useSetCommandPreview()
    const { settings } = useSettings()

    const lockReason = useLockReason(preview.typedCommand)
    const shownNote = lockReason ?? note

    const control = cloneElement(render, {
        // A checkbox reports a change even when its click is cancelled.
        ...(lockReason !== null && { 'aria-disabled': true, onChange: () => {} }),
        onMouseEnter: () => setPreview(preview),
        onMouseLeave: () => setPreview(null),
        onFocus: () => setPreview(preview),
        onBlur: () => setPreview(null),
        onClick: (event: MouseEvent<HTMLElement>) => {
            setPreview(null)
            if (lockReason !== null) {
                event.preventDefault()
                return
            }
            render.props.onClick?.(event)
        }
    })

    if (!settings.commandCard && shownNote === undefined && menuCommand === undefined) return control

    return (
        <Tooltip.Root>
            <Tooltip.Trigger render={control} />
            <Tooltip.Portal>
                <TooltipPositioner side={shownNote === undefined ? 'bottom' : 'right'} sideOffset={6}>
                    <Tooltip.Popup
                        className={settings.commandCard ? 'popover-card' : 'popover-card w-auto max-w-80'}
                    >
                        {settings.commandCard && (
                            <>
                                <span className="flex items-center gap-3">
                                    <span className="command-box flex-1">{preview.typedCommand}</span>
                                    {menuCommand !== undefined && <ShortcutText command={menuCommand} />}
                                </span>
                                {preview.ranCommand && (
                                    <span className="text-small text-ink-2">
                                        Runs <span className="font-mono text-code">{preview.ranCommand}</span>
                                    </span>
                                )}
                                <span className="text-ink-2">{preview.explanation}</span>
                            </>
                        )}
                        {!settings.commandCard && menuCommand !== undefined && (
                            <ShortcutLine command={menuCommand} label={label} />
                        )}
                        {shownNote !== undefined && <span>{shownNote}</span>}
                    </Tooltip.Popup>
                </TooltipPositioner>
            </Tooltip.Portal>
        </Tooltip.Root>
    )
}
