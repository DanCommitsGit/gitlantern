import { Combobox } from '@base-ui/react/combobox'
import { ContextMenu } from '@base-ui/react/context-menu'
import { Menu } from '@base-ui/react/menu'
import { Popover } from '@base-ui/react/popover'
import { Select } from '@base-ui/react/select'
import { Tooltip } from '@base-ui/react/tooltip'
import type { ComponentProps } from 'react'

/**
 * The positioner of every popup. Each one keeps the popup below the title bar and no larger than the room
 * around its anchor. A lint rule rejects Base UI's positioners in other files.
 */

// A getter, because the title bar's height in page pixels changes with zoom.
const BELOW_TITLE_BAR = {
    get top(): number {
        return document.querySelector('.title-bar')?.getBoundingClientRect().bottom ?? 5
    },
    bottom: 5,
    left: 5,
    right: 5
}

const SHARED = { className: 'popup-positioner', collisionPadding: BELOW_TITLE_BAR }

type PositionerProps<Positioner extends React.ElementType> = Omit<
    ComponentProps<Positioner>,
    keyof typeof SHARED
>

export function MenuPositioner(props: PositionerProps<typeof Menu.Positioner>): React.JSX.Element {
    return <Menu.Positioner {...props} {...SHARED} />
}

export function ContextMenuPositioner(
    props: PositionerProps<typeof ContextMenu.Positioner>
): React.JSX.Element {
    return <ContextMenu.Positioner {...props} {...SHARED} />
}

export function PopoverPositioner(props: PositionerProps<typeof Popover.Positioner>): React.JSX.Element {
    // A popover that fits neither above nor below its anchor shrinks rather than moving to a side.
    return <Popover.Positioner collisionAvoidance={{ fallbackAxisSide: 'none' }} {...props} {...SHARED} />
}

export function TooltipPositioner(props: PositionerProps<typeof Tooltip.Positioner>): React.JSX.Element {
    return <Tooltip.Positioner {...props} {...SHARED} />
}

/** Also places the popup of an `Autocomplete`. */
export function ComboboxPositioner(props: PositionerProps<typeof Combobox.Positioner>): React.JSX.Element {
    return <Combobox.Positioner {...props} {...SHARED} />
}

/** The list opens below or above its button, never over the button. */
export function SelectPositioner(
    props: Omit<PositionerProps<typeof Select.Positioner>, 'alignItemWithTrigger'>
): React.JSX.Element {
    return <Select.Positioner {...props} {...SHARED} alignItemWithTrigger={false} />
}
