import { Autocomplete } from '@base-ui/react/autocomplete'
import { Popover } from '@base-ui/react/popover'
import { useId, useState, type ReactElement, type ReactNode } from 'react'
import { useSetCommandPreview, type CommandPreview } from '../command-preview'
import { SearchHighlight } from '../search/SearchHighlight'
import { useSearchFocus } from '../search/use-search-focus'
import { useSettings } from '../settings/settings-context'
import { ExplanationLine } from './ExplanationLine'
import { PopoverPositioner } from './popup-positioners'

export interface RefPickerGroup<Item> {
    // The heading over the group; empty for a group without one.
    value: string
    items: Item[]
}

export interface RefPickerPlacement {
    // The element the picker opens under.
    anchor: HTMLElement | null
    align: 'start' | 'center'
}

interface RefPickerProps<Item> {
    // null while closed.
    placement: RefPickerPlacement | null
    label: string
    query: string
    onQueryChange(query: string): void
    // Keep the same array while the items are the same, or the first item is highlighted again.
    groups: readonly RefPickerGroup<Item>[]
    keyOf(item: Item): string
    // What goes inside an item's row.
    renderItem(item: Item): ReactNode
    // Puts something around an item's row, such as a context menu.
    wrapItem?(item: Item, row: ReactElement, key: string): ReactElement
    // Without it, or for an item it gives null for, the picker shows no command.
    previewOf?(item: Item): CommandPreview | null
    // Shown when nothing matches the typed text.
    emptyText?: string
    onPick(item: Item): void
    onClose(): void
}

/** A popup with a search field over grouped branches and the like, and a line under it that explains the highlighted item. */
export function RefPicker<Item>({
    placement,
    label,
    query,
    onQueryChange,
    groups,
    keyOf,
    renderItem,
    wrapItem,
    previewOf,
    emptyText,
    onPick,
    onClose
}: RefPickerProps<Item>): React.JSX.Element {
    const [highlighted, setHighlighted] = useState<Item | null>(null)
    const setStripPreview = useSetCommandPreview()
    const { isSearchFocused, focusHandlers } = useSearchFocus()
    const { commandCard } = useSettings().settings
    const explanationId = useId()
    const highlightedPreview = highlighted === null ? undefined : previewOf?.(highlighted)

    return (
        <Popover.Root open={placement !== null} onOpenChange={(open) => !open && onClose()}>
            <Popover.Portal>
                <PopoverPositioner
                    anchor={placement?.anchor}
                    side="bottom"
                    align={placement?.align ?? 'start'}
                    sideOffset={6}
                >
                    <Popover.Popup className="popover-card w-90 gap-1 p-1">
                        <Autocomplete.Root
                            inline
                            open
                            items={groups}
                            filter={null}
                            value={query}
                            onValueChange={onQueryChange}
                            autoHighlight="always"
                            onItemHighlighted={(item: Item | undefined) => {
                                setHighlighted(item ?? null)
                                setStripPreview(item === undefined ? null : (previewOf?.(item) ?? null))
                            }}
                        >
                            <label className="flex flex-col gap-1 px-2 pt-1.5">
                                <span className="text-label text-ink-2">{label}</span>
                                <Autocomplete.Input
                                    className="input font-mono"
                                    aria-describedby={highlightedPreview ? explanationId : undefined}
                                    {...focusHandlers}
                                />
                            </label>
                            {emptyText !== undefined && (
                                <Autocomplete.Empty>
                                    <div className="px-2 py-1.5 text-small text-ink-3">{emptyText}</div>
                                </Autocomplete.Empty>
                            )}
                            <SearchHighlight query={query} mode="fuzzy" isSearchFocused={isSearchFocused}>
                                <Autocomplete.List className="max-h-80 overflow-auto">
                                    {(group: RefPickerGroup<Item>) => (
                                        <Autocomplete.Group key={group.value} items={group.items}>
                                            {group.value !== '' && (
                                                <Autocomplete.GroupLabel className="menu-group-label">
                                                    {group.value}
                                                </Autocomplete.GroupLabel>
                                            )}
                                            <Autocomplete.Collection>
                                                {(item: Item) => {
                                                    const key = keyOf(item)
                                                    const row = (
                                                        <Autocomplete.Item
                                                            key={key}
                                                            value={item}
                                                            className="menu-item"
                                                            onClick={() => onPick(item)}
                                                        >
                                                            {renderItem(item)}
                                                        </Autocomplete.Item>
                                                    )
                                                    return wrapItem?.(item, row, key) ?? row
                                                }}
                                            </Autocomplete.Collection>
                                        </Autocomplete.Group>
                                    )}
                                </Autocomplete.List>
                            </SearchHighlight>
                        </Autocomplete.Root>
                        {highlightedPreview && (
                            <ExplanationLine
                                id={explanationId}
                                text={highlightedPreview.explanation}
                                command={highlightedPreview.typedCommand}
                                showsCommand={commandCard}
                            />
                        )}
                    </Popover.Popup>
                </PopoverPositioner>
            </Popover.Portal>
        </Popover.Root>
    )
}
