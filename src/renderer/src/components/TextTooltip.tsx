import { Tooltip } from '@base-ui/react/tooltip'
import type { ReactElement } from 'react'

interface TextTooltipProps {
    text: string
    // The element the tooltip describes. The element must be focusable so keyboard users can see the text.
    children: ReactElement
    // Which side of the element the text appears on. Above it by default.
    side?: 'top' | 'right'
}

export function TextTooltip({ text, children, side = 'top' }: TextTooltipProps): React.JSX.Element {
    return (
        <Tooltip.Root>
            <Tooltip.Trigger render={children} />
            <Tooltip.Portal>
                <Tooltip.Positioner side={side} sideOffset={6} align="start">
                    <Tooltip.Popup className="popover-card w-auto max-w-120 whitespace-pre-wrap">
                        {text}
                    </Tooltip.Popup>
                </Tooltip.Positioner>
            </Tooltip.Portal>
        </Tooltip.Root>
    )
}
