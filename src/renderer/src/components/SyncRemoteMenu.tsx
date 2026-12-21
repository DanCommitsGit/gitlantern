import { Menu } from '@base-ui/react/menu'
import { ChevronDown, ChevronRight, Pin } from 'lucide-react'
import type { CommandPreview } from '../command-preview'
import { CommandControl } from './CommandControl'
import { ITEM_CLASS } from './PopupMenuItems'
import { TextTooltip } from './TextTooltip'

export interface SyncMenuRow {
    // The remote's name.
    label: string
    preview: CommandPreview
    onSelect(): void
    // The button that makes this row's remote the one the toolbar button uses. Left out for rows that can't be.
    pin?: {
        // True on the row the toolbar button uses now.
        isOn: boolean
        // Shown on hover and read by screen readers.
        hoverText: string
        onSelect(): void
    }
}

export interface SyncMenuChange {
    // What changed, such as "This branch now pushes to forgejo".
    text: string
    actions: { label: string; onSelect(): void }[]
}

export interface SyncMenuSummaryLine {
    name: string
    value: string
}

interface SyncRemoteMenuProps {
    // Label of the arrow button, read by screen readers and shown on hover.
    arrowLabel: string
    heading: string
    rows: SyncMenuRow[]
    isDisabled: boolean
    change?: SyncMenuChange
    summaryTitle: string
    summary: SyncMenuSummaryLine[]
    isOpen: boolean
    onOpenChange(isOpen: boolean): void
    // Classes of the arrow button.
    arrowClassName: string
}

// The arrow beside a sync button and the menu it opens: one row per remote that runs the button's command against that
// remote once, and an optional pin on each row.
export function SyncRemoteMenu({
    arrowLabel,
    heading,
    rows,
    isDisabled,
    change,
    summaryTitle,
    summary,
    isOpen,
    onOpenChange,
    arrowClassName
}: SyncRemoteMenuProps): React.JSX.Element {
    return (
        <Menu.Root open={isOpen} onOpenChange={onOpenChange}>
            <Menu.Trigger
                className={arrowClassName}
                disabled={isDisabled}
                aria-label={arrowLabel}
                title={arrowLabel}
            >
                <ChevronDown className="size-4" aria-hidden="true" />
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Positioner side="bottom" align="end" sideOffset={4}>
                    <Menu.Popup className="popover-card menu-popup max-w-80">
                        <Menu.Group>
                            <Menu.GroupLabel className="menu-group-label">{heading}</Menu.GroupLabel>
                            {rows.map((row) => (
                                <div key={row.label} className="flex items-stretch" role="none">
                                    <CommandControl
                                        preview={row.preview}
                                        render={
                                            <Menu.Item
                                                className={`${ITEM_CLASS} min-w-0 flex-1 ${row.pin ? 'rounded-r-none' : ''}`}
                                                disabled={isDisabled}
                                                onClick={row.onSelect}
                                            >
                                                <span className="truncate">{row.label}</span>
                                            </Menu.Item>
                                        }
                                    />
                                    {row.pin && (
                                        <TextTooltip text={row.pin.hoverText} side="right">
                                            <Menu.CheckboxItem
                                                className={`${ITEM_CLASS} w-8 flex-none justify-center rounded-l-none border-l border-line px-0 ${row.pin.isOn ? 'text-ink' : 'text-ink-3'}`}
                                                checked={row.pin.isOn}
                                                closeOnClick={false}
                                                aria-label={row.pin.hoverText}
                                                onClick={row.pin.isOn ? undefined : row.pin.onSelect}
                                            >
                                                <Pin
                                                    className="size-4"
                                                    fill={row.pin.isOn ? 'currentColor' : 'none'}
                                                    aria-hidden="true"
                                                />
                                            </Menu.CheckboxItem>
                                        </TextTooltip>
                                    )}
                                </div>
                            ))}
                        </Menu.Group>
                        {change && (
                            <>
                                <Menu.Separator className="my-1 h-px bg-line" />
                                <div role="status" className="px-2 py-1 text-small text-ink-2">
                                    {change.text}
                                </div>
                                {change.actions.map((action) => (
                                    <Menu.Item
                                        key={action.label}
                                        className={`${ITEM_CLASS} text-small`}
                                        closeOnClick={false}
                                        onClick={action.onSelect}
                                    >
                                        {action.label}
                                    </Menu.Item>
                                ))}
                            </>
                        )}
                        <Menu.Separator className="my-1 h-px bg-line" />
                        <Menu.SubmenuRoot>
                            <Menu.SubmenuTrigger className={ITEM_CLASS}>
                                <span className="centered-label flex-1">{summaryTitle}</span>
                                <ChevronRight className="size-4 flex-none text-ink-3" aria-hidden="true" />
                            </Menu.SubmenuTrigger>
                            <Menu.Portal>
                                <Menu.Positioner>
                                    <Menu.Popup className="popover-card menu-popup max-w-80">
                                        {summary.map((line) => (
                                            <div
                                                key={line.name}
                                                className="flex justify-between gap-4 px-2 py-1 text-small"
                                            >
                                                <span className="flex-none text-ink-3">{line.name}</span>
                                                <span className="truncate">{line.value}</span>
                                            </div>
                                        ))}
                                    </Menu.Popup>
                                </Menu.Positioner>
                            </Menu.Portal>
                        </Menu.SubmenuRoot>
                    </Menu.Popup>
                </Menu.Positioner>
            </Menu.Portal>
        </Menu.Root>
    )
}
