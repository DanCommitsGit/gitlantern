import { Popover } from '@base-ui/react/popover'
import { Search } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react'
import type { RepositoryStatus } from '../../../shared/repository-types'
import type { CommandView } from '../../../shared/typed-command/command-view'
import { useSetCommandPreview } from '../command-preview'
import { findAction } from '../command-search/find-action'
import { readSearchActions } from '../command-search/read-search-actions'
import type { SearchAction } from '../command-search/search-action'
import { readBoxActions } from '../command-search/use-command-list'
import { isDialogOpen } from '../open-dialogs'
import type { TypedCommandSession } from '../typed-command/use-typed-command'
import { useMenuCommand } from '../use-menu-command'
import { CommandSearchBox, type ChosenRow } from './CommandSearchBox'
import { PopoverPositioner } from './popup-positioners'
import { ShortcutTooltip } from './ShortcutTooltip'

/** The repository whose git commands can be typed into the box. */
export interface TypedCommandRepository {
    session: TypedCommandSession
    status: RepositoryStatus | null
    // `line` is the typed command the view shows.
    openView(view: CommandView, line: string): void
}

/** The Search commands button, and the box it opens, which drops from the bottom edge of `anchor`. */
export function CommandSearch({
    anchor,
    repository
}: {
    anchor: RefObject<HTMLElement | null>
    repository?: TypedCommandRepository
}): React.JSX.Element {
    const [isOpen, setIsOpen] = useState(false)
    const [actionsAtOpening, setActionsAtOpening] = useState<SearchAction[]>([])
    const [queryAtOpening, setQueryAtOpening] = useState('')
    const setStripPreview = useSetCommandPreview()
    const session = repository?.session ?? null
    // Edit items such as Paste act on the focused element, so a chosen item runs once focus is back where it was.
    const focusBeforeSearch = useRef<HTMLElement | null>(null)
    // The row to run once the box has closed.
    const chosen = useRef<ChosenRow | null>(null)
    const handleEscape = useRef<() => boolean>(null)

    function open(query = ''): void {
        // The shortcut while the box is open would remember the search field as the focus to go back to.
        if (isOpen) return
        const focused = document.activeElement
        focusBeforeSearch.current =
            focused instanceof HTMLElement && focused !== document.body ? focused : null
        setActionsAtOpening(readBoxActions())
        setQueryAtOpening(query)
        setIsOpen(true)
        session?.boxOpened()
    }

    useMenuCommand('searchCommands', () => open())
    useMenuCommand('typeGitCommand', session ? () => open('git ') : null)

    const openForSession = useEffectEvent(open)
    const registerBox = session?.registerBox
    useEffect(() => registerBox?.(() => openForSession()), [registerBox])

    const focusTarget = (): HTMLElement | null =>
        focusBeforeSearch.current?.isConnected ? focusBeforeSearch.current : null

    function close(): void {
        setStripPreview(null)
        setIsOpen(false)
        session?.boxClosed()
    }

    function choose(row: ChosenRow): void {
        chosen.current = row
        close()
    }

    function runChosenAction(isStillOpen: boolean): void {
        if (isStillOpen) return
        const picked = chosen.current
        if (picked === null) return
        chosen.current = null
        // After the popover has given focus back, so it can't take focus from what the action opens.
        setTimeout(() => {
            focusTarget()?.focus()
            if (picked.view) {
                if (!isDialogOpen()) repository?.openView(picked.view, picked.text ?? '')
                return
            }
            const found = findAction(readSearchActions(), picked.id)
            const action = picked.commit ? found?.commitPicker?.rowFor(picked.commit) : found
            if (!action || action.disabled || isDialogOpen()) return
            if (picked.text === undefined) action.onSelect?.()
            else action.onSelectWithText?.(picked.text)
        })
    }

    return (
        <Popover.Root
            open={isOpen}
            onOpenChange={(nextOpen, details) => {
                if (nextOpen) open()
                // git's question dialog opens above the box, which stays open behind it.
                else if (details.reason !== 'escape-key' && isDialogOpen()) details.cancel()
                else if (details.reason === 'escape-key' && handleEscape.current?.()) details.cancel()
                else close()
            }}
            onOpenChangeComplete={runChosenAction}
        >
            <ShortcutTooltip command="searchCommands">
                <Popover.Trigger
                    className="button button-quiet button-icon flex-none"
                    aria-label="Search commands"
                    // Keeps focus where it is, for Paste and the other Edit items.
                    onMouseDown={(event) => event.preventDefault()}
                >
                    <Search className="size-4" aria-hidden="true" />
                </Popover.Trigger>
            </ShortcutTooltip>
            <Popover.Portal>
                <PopoverPositioner anchor={anchor} side="bottom" align="center" sideOffset={6}>
                    <CommandSearchBox
                        actionsAtOpening={actionsAtOpening}
                        queryAtOpening={queryAtOpening}
                        session={session}
                        status={repository?.status ?? null}
                        onChoose={choose}
                        escapeRef={handleEscape}
                        finalFocus={() => focusTarget() ?? false}
                    />
                </PopoverPositioner>
            </Popover.Portal>
        </Popover.Root>
    )
}
