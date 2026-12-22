import { Autocomplete } from '@base-ui/react/autocomplete'
import { Popover } from '@base-ui/react/popover'
import { useMemo, useRef, useState, type RefObject } from 'react'
import { searchableMenuItems, type SearchableMenuItem } from '../../../shared/app-menus'
import { searchByWords, type SearchTexts } from '../../../shared/word-search'
import { HighlightedText, SearchHighlight } from '../search/SearchHighlight'
import { useSearchFocus } from '../search/use-search-focus'
import { shortcutText } from '../shortcut-text'
import { useMenuCommand, useRunnableMenuCommands } from '../use-menu-command'
import { PopoverPositioner } from './popup-positioners'

const ITEMS = searchableMenuItems(window.api.platform)

const textsOfItem = ({ label, searchWords }: SearchableMenuItem): SearchTexts => ({
    visible: [label],
    searchWords
})

/** The Search commands box, which drops from the bottom edge of `anchor`. */
export function CommandSearch({ anchor }: { anchor: RefObject<HTMLElement | null> }): React.JSX.Element {
    const [isOpen, setIsOpen] = useState(false)
    const [query, setQuery] = useState('')
    const runnableCommands = useRunnableMenuCommands()
    const { isSearchFocused, focusHandlers } = useSearchFocus()
    // Edit items such as Paste act on the focused element, so a chosen item runs once focus is back where it was.
    const focusBeforeSearch = useRef<HTMLElement | null>(null)
    const chosenItemId = useRef<string | null>(null)
    // Memoized, because Autocomplete highlights the first item again whenever the `items` prop changes.
    const { items, matchMode } = useMemo(() => searchByWords(ITEMS, query, textsOfItem), [query])

    useMenuCommand('searchCommands', () => {
        const focused = document.activeElement
        focusBeforeSearch.current =
            focused instanceof HTMLElement && focused !== document.body ? focused : null
        setIsOpen(true)
    })

    const focusTarget = (): HTMLElement | null =>
        focusBeforeSearch.current?.isConnected ? focusBeforeSearch.current : null
    const canRun = (item: SearchableMenuItem): boolean =>
        item.command === undefined || runnableCommands.includes(item.command)

    function choose(item: SearchableMenuItem): void {
        if (!canRun(item)) return
        chosenItemId.current = item.id
        setIsOpen(false)
    }

    function runChosenItem(open: boolean): void {
        if (open) return
        setQuery('')
        const id = chosenItemId.current
        if (id === null) return
        chosenItemId.current = null
        focusTarget()?.focus()
        void window.api.runMenuItem(id)
    }

    return (
        <Popover.Root open={isOpen} onOpenChange={setIsOpen} onOpenChangeComplete={runChosenItem}>
            <Popover.Portal>
                <PopoverPositioner anchor={anchor} side="bottom" align="center" sideOffset={6}>
                    <Popover.Popup
                        className="popover-card w-110 gap-1 p-1"
                        finalFocus={() => focusTarget() ?? false}
                    >
                        <Autocomplete.Root
                            inline
                            open
                            items={items}
                            filter={null}
                            value={query}
                            onValueChange={setQuery}
                            autoHighlight="always"
                        >
                            <Autocomplete.Input
                                className="input"
                                aria-label="Search commands"
                                placeholder="Search commands"
                                {...focusHandlers}
                            />
                            <SearchHighlight query={query} mode={matchMode} isSearchFocused={isSearchFocused}>
                                <Autocomplete.List className="max-h-96 overflow-auto">
                                    {(item: SearchableMenuItem) => (
                                        <Autocomplete.Item
                                            key={item.id}
                                            value={item}
                                            disabled={!canRun(item)}
                                            className="menu-item justify-between gap-6 data-disabled:cursor-default data-disabled:text-ink-3"
                                            onClick={() => choose(item)}
                                        >
                                            <span>
                                                <HighlightedText text={item.label} />
                                                <span className="ml-2 text-small text-ink-3">
                                                    {item.menuLabel}
                                                </span>
                                            </span>
                                            {item.accelerator && (
                                                <span className="font-mono text-small text-ink-3">
                                                    {shortcutText(item.accelerator, window.api.platform)}
                                                </span>
                                            )}
                                        </Autocomplete.Item>
                                    )}
                                </Autocomplete.List>
                            </SearchHighlight>
                            {items.length === 0 && (
                                <p className="px-2 py-3 text-center text-small text-ink-3">
                                    No matching commands
                                </p>
                            )}
                        </Autocomplete.Root>
                    </Popover.Popup>
                </PopoverPositioner>
            </Popover.Portal>
        </Popover.Root>
    )
}
