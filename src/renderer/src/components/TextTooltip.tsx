import { Tooltip } from '@base-ui/react/tooltip'
import type { HTMLAttributes, ReactElement } from 'react'
import { TooltipPositioner } from './popup-positioners'

// Other props go to the element, so a ContextMenu can wrap a TextTooltip.
interface TextTooltipProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
    // null shows no tooltip and keeps the element mounted, so a popup anchored to the element stays put.
    text: string | null
    // The element the tooltip describes. The element must be focusable so keyboard users can see the text.
    children: ReactElement
    // Which side of the element the text appears on. Above it by default.
    side?: 'top' | 'right'
}

export function TextTooltip({
    text,
    children,
    side = 'top',
    ...elementProps
}: TextTooltipProps): React.JSX.Element {
    return (
        <Tooltip.Root disabled={text === null}>
            <Tooltip.Trigger {...elementProps} render={children} />
            <Tooltip.Portal>
                <TooltipPositioner side={side} sideOffset={6} align="start">
                    <Tooltip.Popup className="popover-card w-auto max-w-[min(30rem,var(--available-width))] whitespace-pre-wrap">
                        {text}
                    </Tooltip.Popup>
                </TooltipPositioner>
            </Tooltip.Portal>
        </Tooltip.Root>
    )
}
