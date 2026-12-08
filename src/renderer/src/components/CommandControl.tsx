import { Tooltip } from '@base-ui/react/tooltip'
import { cloneElement, type HTMLAttributes, type MouseEvent, type ReactElement } from 'react'
import { useSetCommandPreview, type CommandPreview } from '../command-preview'
import { useSettings } from '../settings/settings-context'

interface CommandControlProps {
    preview: CommandPreview
    render: ReactElement<HTMLAttributes<HTMLElement>>
    // Shown on hover even when the command card setting is off, and in the card when it is on. A card with a note
    // goes to the right of the control, so in a menu it doesn't cover the next item.
    note?: string
}

// Shows a control's command in the strip, and in a card when that setting is on.
export function CommandControl({ preview, render, note }: CommandControlProps): React.JSX.Element {
    const setPreview = useSetCommandPreview()
    const { settings } = useSettings()

    const control = cloneElement(render, {
        onMouseEnter: () => setPreview(preview),
        onMouseLeave: () => setPreview(null),
        onFocus: () => setPreview(preview),
        onBlur: () => setPreview(null),
        onClick: (event: MouseEvent<HTMLElement>) => {
            setPreview(null)
            render.props.onClick?.(event)
        }
    })

    if (!settings.commandCard && note === undefined) return control

    return (
        <Tooltip.Root>
            <Tooltip.Trigger render={control} />
            <Tooltip.Portal>
                <Tooltip.Positioner side={note === undefined ? 'bottom' : 'right'} sideOffset={6}>
                    <Tooltip.Popup
                        className={settings.commandCard ? 'popover-card' : 'popover-card w-auto max-w-80'}
                    >
                        {settings.commandCard && (
                            <>
                                <span className="command-box">{preview.typedCommand}</span>
                                {preview.ranCommand && (
                                    <span className="text-small text-ink-2">
                                        Runs <span className="font-mono text-code">{preview.ranCommand}</span>
                                    </span>
                                )}
                                <span className="text-ink-2">{preview.explanation}</span>
                            </>
                        )}
                        {note !== undefined && <span>{note}</span>}
                    </Tooltip.Popup>
                </Tooltip.Positioner>
            </Tooltip.Portal>
        </Tooltip.Root>
    )
}
