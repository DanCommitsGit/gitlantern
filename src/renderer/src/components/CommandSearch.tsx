import { Autocomplete } from '@base-ui/react/autocomplete'
import { Popover } from '@base-ui/react/popover'
import { Search } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react'
import type { Commit } from '../../../shared/history-types'
import { useSetCommandPreview } from '../command-preview'
import { findAction } from '../command-search/find-action'
import {
    groupByHeading,
    matchActions,
    matchChoices,
    type ActionMatches
} from '../command-search/match-actions'
import { readSearchActions } from '../command-search/read-search-actions'
import type { SearchAction } from '../command-search/search-action'
import { useCommitPicker } from '../command-search/use-commit-picker'
import { subscribeToCommitState } from '../command-search/use-commit-search-actions'
import { menuDetails, searchActions } from '../command-search/use-search-actions'
import { isDialogOpen } from '../open-dialogs'
import { SearchHighlight } from '../search/SearchHighlight'
import { useSearchFocus } from '../search/use-search-focus'
import { useSettings } from '../settings/settings-context'
import { useMenuCommand } from '../use-menu-command'
import { useNameValidity } from '../use-name-validity'
import { CommandSearchInput } from './CommandSearchInput'
import { CommandSearchList } from './CommandSearchList'
import { ExplanationLine } from './ExplanationLine'
import { PopoverPositioner } from './popup-positioners'
import { ShortcutTooltip } from './ShortcutTooltip'

/** The Search commands button, and the box it opens, which drops from the bottom edge of `anchor`. */
export function CommandSearch({ anchor }: { anchor: RefObject<HTMLElement | null> }): React.JSX.Element {
    const [isOpen, setIsOpen] = useState(false)
    const [query, setQuery] = useState('')
    // Read when the box opens, and again only when a component with rows mounts or unmounts, so a change of status
    // doesn't move the rows under the highlight.
    const [actions, setActions] = useState<SearchAction[]>([])
    const [highlighted, setHighlighted] = useState<SearchAction | null>(null)
    // The row whose choices are listed in place of the commands.
    const [stepId, setStepId] = useState<string | null>(null)
    const inputRef = useRef<HTMLInputElement>(null)
    const { isSearchFocused, focusHandlers } = useSearchFocus()
    const setStripPreview = useSetCommandPreview()
    const { commandCard } = useSettings().settings
    const explanationId = useId()
    // Edit items such as Paste act on the focused element, so a chosen item runs once focus is back where it was.
    const focusBeforeSearch = useRef<HTMLElement | null>(null)
    // The row to run once the box has closed, and the commit picked for the row.
    const chosen = useRef<{ id: string; commit?: Commit } | null>(null)

    const step = actions.find((action) => action.id === stepId)
    const picker = step?.commitPicker
    const commits = useCommitPicker(stepId, picker?.onRecord, query)
    const commitList = commits.list
    const commitRows = useMemo(
        () => (picker ? (commitList?.commits.map((commit) => picker.rowFor(commit)) ?? []) : null),
        [picker, commitList]
    )
    const rows = commitRows ?? step?.choices ?? actions
    // Memoized, so the items keep their identity between renders that change nothing in the list.
    const matches = useMemo((): ActionMatches => {
        if (commitRows) {
            const matchMode = commitList?.hasExactMatch === false ? 'fuzzy' : 'words'
            return { actions: commitRows, matchMode, highlightQuery: commitList?.search ?? '' }
        }
        return step ? matchChoices(step, query) : matchActions(rows, query)
    }, [commitRows, commitList, step, rows, query])
    const newBranchName = matches.actions.find((action) => action.newBranchName)?.newBranchName ?? ''
    // The create row stays while git is asked, so the highlight doesn't move to another row and back.
    const isNameRefused = useNameValidity(newBranchName, window.api.isValidBranchName) === false
    const groups = useMemo(
        () => groupByHeading(matches.actions.filter((action) => !(isNameRefused && action.newBranchName))),
        [matches, isNameRefused]
    )
    const { matchMode, highlightQuery } = matches
    // Nothing typed and loose matches start with no row highlighted. Autocomplete keeps its highlighted position when
    // autoHighlight turns off or the rows change, and drops the position for an empty list, so those rows are listed
    // one render later.
    const isUnpicked = query.trim() === '' || matchMode === 'fuzzy'
    // The commits of each search are a new list, so a highlighted position never carries over to other commits.
    const listKey = picker ? `${stepId} ${commitList?.search}` : rows
    const [listed, setListed] = useState<{
        key: readonly SearchAction[] | string | null
        isUnpicked: boolean
    } | null>(null)
    if (!isUnpicked && listed?.isUnpicked) setListed({ ...listed, isUnpicked })
    const isDroppingHighlight = listed?.key !== listKey || (isUnpicked && !listed.isUnpicked)
    const listRows = useCallback(
        (marker: HTMLElement | null) => {
            if (marker !== null) setListed({ key: listKey, isUnpicked })
        },
        [listKey, isUnpicked]
    )
    const noItems = useMemo(() => [], [])

    useEffect(() => {
        if (!isOpen) return
        const readAgain = (): void => setActions(readSearchActions())
        const unsubscribeActions = searchActions.subscribe(readAgain)
        const unsubscribeDetails = menuDetails.subscribe(readAgain)
        return () => {
            unsubscribeActions()
            unsubscribeDetails()
        }
    }, [isOpen])

    function open(): void {
        // The shortcut while the box is open would remember the search field as the focus to go back to.
        if (isOpen) return
        const focused = document.activeElement
        focusBeforeSearch.current =
            focused instanceof HTMLElement && focused !== document.body ? focused : null
        setActions(readSearchActions())
        setIsOpen(true)
    }

    useMenuCommand('searchCommands', open)

    const focusTarget = (): HTMLElement | null =>
        focusBeforeSearch.current?.isConnected ? focusBeforeSearch.current : null

    function close(): void {
        setStripPreview(null)
        setIsOpen(false)
    }

    // Draws the box again when a commit's row may have changed.
    const [, setCommitStateCount] = useState(0)
    useEffect(
        () => (picker ? subscribeToCommitState(() => setCommitStateCount((count) => count + 1)) : undefined),
        [picker]
    )

    // A commit's row as things are now, which the listed row may trail.
    const currentRow = (action: SearchAction): SearchAction =>
        picker && action.commit ? picker.rowFor(action.commit) : action
    const shown = highlighted && currentRow(highlighted)

    // Lists the choices of a row, or the commands again.
    function showStep(id: string | null, search = ''): void {
        setStepId(id)
        setQuery(search)
        setHighlighted(null)
        setStripPreview(null)
        inputRef.current?.focus()
    }

    function choose(action: SearchAction): void {
        if (currentRow(action).disabled) return
        if (action.choicePlaceholder !== undefined) {
            showStep(action.id, action.commitSearch)
            return
        }
        chosen.current =
            action.commit && stepId !== null ? { id: stepId, commit: action.commit } : { id: action.id }
        close()
    }

    function runChosenAction(isStillOpen: boolean): void {
        if (isStillOpen) return
        setQuery('')
        setHighlighted(null)
        setStepId(null)
        const picked = chosen.current
        if (picked === null) return
        chosen.current = null
        // After the popover has given focus back, so it can't take focus from what the action opens.
        setTimeout(() => {
            focusTarget()?.focus()
            const found = findAction(readSearchActions(), picked.id)
            const action = picked.commit ? found?.commitPicker?.rowFor(picked.commit) : found
            if (action && !action.disabled && !isDialogOpen()) action.onSelect?.()
        })
    }

    return (
        <Popover.Root
            open={isOpen}
            onOpenChange={(nextOpen) => (nextOpen ? open() : close())}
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
                    <Popover.Popup
                        className="popover-card w-110 gap-1 p-1"
                        finalFocus={() => focusTarget() ?? false}
                    >
                        <Autocomplete.Root
                            inline
                            open
                            items={isDroppingHighlight ? noItems : groups}
                            filter={null}
                            value={query}
                            // Choosing a row writes its label into the input otherwise.
                            onValueChange={(value, { reason }) => reason !== 'item-press' && setQuery(value)}
                            autoHighlight={isUnpicked ? false : 'always'}
                            onItemHighlighted={(action: SearchAction | undefined) => {
                                setHighlighted(action ?? null)
                                setStripPreview(action?.preview ?? null)
                                if (action?.commit) picker?.highlight(action.commit)
                            }}
                        >
                            <CommandSearchInput
                                ref={inputRef}
                                choicePlaceholder={step?.choicePlaceholder}
                                onBack={step && (() => showStep(null))}
                                aria-describedby={explanationId}
                                onKeyDown={(event) => {
                                    if (event.key === 'Backspace' && step && query === '') showStep(null)
                                    // Rows of an older search can't be picked or run with the keyboard.
                                    const isPickingKey = ['Enter', 'ArrowUp', 'ArrowDown'].includes(event.key)
                                    if (picker && !commits.isCurrent && isPickingKey) {
                                        event.preventDefault()
                                        event.preventBaseUIHandler()
                                        commits.readNow()
                                    }
                                }}
                                {...focusHandlers}
                            />
                            <SearchHighlight
                                query={highlightQuery}
                                mode={matchMode}
                                isSearchFocused={isSearchFocused}
                            >
                                <CommandSearchList
                                    isDisabled={(action) => currentRow(action).disabled}
                                    onChoose={choose}
                                />
                            </SearchHighlight>
                            {isDroppingHighlight && <span hidden ref={listRows} />}
                            {groups.length === 0 && (!picker || commits.isCurrent) && (
                                <p className="px-2 py-3 text-center text-small text-ink-3">
                                    {step ? 'No matches' : 'No matching commands'}
                                </p>
                            )}
                        </Autocomplete.Root>
                        <ExplanationLine
                            id={explanationId}
                            text={
                                (shown?.disabled ? shown.note : undefined) ??
                                shown?.preview?.explanation ??
                                shown?.explanation
                            }
                            command={shown?.preview?.typedCommand}
                            showsCommand={commandCard}
                        />
                    </Popover.Popup>
                </PopoverPositioner>
            </Popover.Portal>
        </Popover.Root>
    )
}
