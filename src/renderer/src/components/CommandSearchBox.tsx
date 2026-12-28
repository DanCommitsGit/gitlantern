import { Autocomplete } from '@base-ui/react/autocomplete'
import { Popover } from '@base-ui/react/popover'
import {
    useCallback,
    useId,
    useImperativeHandle,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type Ref
} from 'react'
import type { Commit } from '../../../shared/history-types'
import type { RepositoryStatus } from '../../../shared/repository-types'
import type { CommandView } from '../../../shared/typed-command/command-view'
import { useSetCommandPreview } from '../command-preview'
import type { SearchAction } from '../command-search/search-action'
import { useCommandList } from '../command-search/use-command-list'
import { isDialogOpen } from '../open-dialogs'
import { SearchHighlight } from '../search/SearchHighlight'
import { useSearchFocus } from '../search/use-search-focus'
import { useSettings } from '../settings/settings-context'
import { tabSuggestion } from '../typed-command/typed-groups'
import { isOnlyGit, isTypedCommand } from '../typed-command/typed-line-text'
import { useCommandView } from '../typed-command/use-command-view'
import { useRunTypedCommand } from '../typed-command/use-run-typed-command'
import { useSuggestionData } from '../typed-command/use-suggestion-data'
import type { TypedCommandSession } from '../typed-command/use-typed-command'
import { useTypedGroups } from '../typed-command/use-typed-groups'
import { useTypedInput } from '../typed-command/use-typed-input'
import { CommandSearchInput } from './CommandSearchInput'
import { CommandSearchList } from './CommandSearchList'
import { ExplanationLine } from './ExplanationLine'
import { TypedCommandAnswer } from './TypedCommandAnswer'
import { TypedCommandList } from './TypedCommandList'
import { TypedCommandOutput } from './TypedCommandOutput'
import { TypedCommandQuestion } from './TypedCommandQuestion'

export interface ChosenRow {
    id: string
    commit?: Commit
    // For a row run with text from a typed command.
    text?: string
    // Opens in place of running a row.
    view?: CommandView
}

interface CommandSearchBoxProps {
    actionsAtOpening: SearchAction[]
    queryAtOpening: string
    // Null without a repository.
    session: TypedCommandSession | null
    status: RepositoryStatus | null
    // Closes the box and then runs the row.
    onChoose(chosen: ChosenRow): void
    // Returns true when Escape did something in the box, which then stays open.
    escapeRef: Ref<() => boolean>
    finalFocus(): HTMLElement | false
}

/** The box that Search commands opens: the list of actions, and typed git commands. */
export function CommandSearchBox({
    actionsAtOpening,
    queryAtOpening,
    session,
    status,
    onChoose,
    escapeRef,
    finalFocus
}: CommandSearchBoxProps): React.JSX.Element {
    // A box that opens on a command starts ready for the next one.
    const [query, setQuery] = useState(() => (session?.command ? 'git ' : queryAtOpening))
    const [highlighted, setHighlighted] = useState<SearchAction | null>(null)
    const inputRef = useRef<HTMLTextAreaElement>(null)
    const answerRef = useRef<HTMLInputElement>(null)
    const outputRef = useRef<HTMLDivElement>(null)
    const { isSearchFocused, focusHandlers } = useSearchFocus()
    const setStripPreview = useSetCommandPreview()
    const { commandCard } = useSettings().settings
    const explanationId = useId()

    const command = session?.command ?? null
    const isRunning = command?.isRunning === true
    const hasRepository = session !== null
    const platform = { platform: window.api.platform }
    const data = useSuggestionData(
        hasRepository,
        isTypedCommand(query, platform),
        command && !command.isRunning ? command.id : null
    )
    const { cursor, readCursor, insert, paste, dropSecondGit } = useTypedInput(inputRef, query, data.commands)
    const list = useCommandList(query, data.commands, actionsAtOpening)
    const { step, picker, commits, stepId } = list
    const isGitMode = step === undefined && isTypedCommand(query, platform)
    const runner = useRunTypedCommand(() => setQuery('git '))
    const { phase } = runner
    const commandView = useCommandView(isGitMode && hasRepository ? query : '')
    const typed = useTypedGroups({
        view: commandView.view,
        query: isGitMode ? query : '',
        cursor,
        actions: list.actions,
        data,
        status,
        hasRepository,
        isChecking: phase.kind === 'checking'
    })

    const groups = isGitMode ? typed.groups : list.groups
    const isUnpicked = isGitMode ? isOnlyGit(query, platform) : list.isUnpicked
    const listKey = isGitMode ? 'typed' : list.listKey
    // Autocomplete keeps its highlighted position when autoHighlight turns off or the rows change, and drops the
    // position for an empty list, so rows that start with no highlight are listed one render later.
    const [listed, setListed] = useState<{ key: typeof listKey; isUnpicked: boolean } | null>(null)
    if (!isUnpicked && listed?.isUnpicked) setListed({ ...listed, isUnpicked })
    const isDroppingHighlight = listed?.key !== listKey || (isUnpicked && !listed.isUnpicked)
    const listRows = useCallback(
        (marker: HTMLElement | null) => {
            if (marker !== null) setListed({ key: listKey, isUnpicked })
        },
        [listKey, isUnpicked]
    )
    const noItems = useMemo(() => [], [])

    // The highlighted row as it is listed now.
    const current =
        highlighted && groups.flatMap((group) => group.items).find((row) => row.id === highlighted.id)
    const shown = current && list.currentRow(current)
    const tabRow = isGitMode && phase.kind === 'editing' ? tabSuggestion(groups, current ?? null) : null

    function focusInput(): void {
        const input = inputRef.current
        input?.focus()
        input?.setSelectionRange(input.value.length, input.value.length)
    }

    const primaryField = (): HTMLElement | null => {
        if (isRunning) return answerRef.current ?? outputRef.current
        if (session?.isOutputWanted.current) return outputRef.current
        return inputRef.current
    }

    // The focused element goes when a command starts or ends, or when input to a command is ended.
    const wasRunning = useRef(isRunning)
    useLayoutEffect(() => {
        const hasEnded = wasRunning.current && !isRunning
        wasRunning.current = isRunning
        if (isDialogOpen()) return
        if (isRunning) (answerRef.current ?? outputRef.current)?.focus()
        else if (hasEnded) focusInput()
    }, [isRunning, command?.waitsFor])

    function editLine(): void {
        runner.edit()
        focusInput()
    }

    useImperativeHandle(escapeRef, () => () => {
        if (phase.kind === 'editing') return false
        editLine()
        return true
    })

    // Lists the choices of a row, or the commands again, or a typed command.
    function showList(id: string | null, search = ''): void {
        list.setStepId(id)
        setQuery(search)
        setHighlighted(null)
        setStripPreview(null)
        inputRef.current?.focus()
    }

    function openView(view: CommandView): void {
        void window.api.rememberTypedCommand(query)
        onChoose(
            view.kind === 'clone' ? { id: 'clone', text: view.url } : { id: 'typed-view', view, text: query }
        )
    }

    function choose(row: SearchAction): void {
        commandView.cancelHold()
        const action = list.currentRow(row)
        if (action.disabled) return
        const { typedLine, fillText, choicePlaceholder } = action
        if (typedLine?.kind === 'suggestion') {
            insert(typedLine.suggestion.insertText, typed.replaceStart, typed.replaceEnd)
        } else if (typedLine?.kind === 'view') openView(typedLine.view)
        else if (typedLine?.kind === 'run') {
            if (dropSecondGit()) return
            if (typed.cloneUrl !== null) onChoose({ id: 'clone', text: typed.cloneUrl })
            else runner.run(query)
        } else if (fillText !== undefined) showList(null, fillText)
        else if (choicePlaceholder !== undefined) showList(action.id, action.commitSearch)
        else {
            onChoose(
                action.commit && stepId !== null ? { id: stepId, commit: action.commit } : { id: action.id }
            )
        }
    }

    function confirm(): void {
        if (phase.kind === 'question') {
            const { confirmedQuestions, trustedFolders } = phase.options
            runner.run(query, {
                confirmedQuestions: [...confirmedQuestions, phase.question.id],
                trustedFolders
            })
        } else if (phase.kind === 'untrusted') {
            const { confirmedQuestions, trustedFolders } = phase.options
            runner.run(query, { confirmedQuestions, trustedFolders: [...trustedFolders, phase.folder] })
        }
        inputRef.current?.focus()
    }

    let explanation = (shown?.disabled ? shown.note : undefined) ?? shown?.preview?.explanation
    explanation ??= shown?.typedLine?.kind === 'run' ? (typed.explanation ?? undefined) : shown?.explanation

    return (
        <Popover.Popup
            className={`popover-card gap-1 p-1 ${command ? 'w-[min(760px,calc(100vw-48px))]' : 'w-110'}`}
            initialFocus={primaryField}
            finalFocus={finalFocus}
            // A question from git gives the focus back to the box itself.
            onFocus={(event) => {
                if (event.target === event.currentTarget) primaryField()?.focus()
            }}
            // A key held down after Enter ran a command must not answer or press whatever has the focus next.
            onKeyDownCapture={(event) => {
                if (event.key !== 'Enter' || !event.repeat) return
                event.preventDefault()
                event.stopPropagation()
            }}
        >
            {command && <TypedCommandOutput key={command.id} command={command} ref={outputRef} />}
            {command && isRunning ? (
                <TypedCommandAnswer command={command} inputRef={answerRef} onStop={() => session?.stop()} />
            ) : (
                <Autocomplete.Root
                    inline
                    open
                    items={isDroppingHighlight ? noItems : groups}
                    filter={null}
                    value={query}
                    // Choosing a row writes its label into the input otherwise.
                    onValueChange={(value, { reason }) => {
                        if (reason === 'item-press' || phase.kind !== 'editing') return
                        if (runner.refusal !== null) runner.edit()
                        setQuery(value)
                        readCursor()
                    }}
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
                        onBack={step && (() => showList(null))}
                        isMonospace={isGitMode}
                        readOnly={phase.kind !== 'editing'}
                        aria-describedby={explanationId}
                        onSelect={readCursor}
                        lineCount={query.split('\n').length}
                        onPaste={(event) => paste(event, step !== undefined)}
                        onKeyDown={(event) => {
                            if (event.key === 'Backspace' && step && query === '') showList(null)
                            const isComposing = event.nativeEvent.isComposing
                            if (event.key === 'Enter') {
                                if (isComposing) event.preventBaseUIHandler()
                                // Only Shift+Enter in a git command adds a line.
                                else if (!(event.shiftKey && isGitMode)) event.preventDefault()
                            }
                            // Base UI moves to the ends of the whole text, not of the line.
                            if ((event.key === 'Home' || event.key === 'End') && query.includes('\n')) {
                                event.preventBaseUIHandler()
                            }
                            let isSecondGit = false
                            const isSpaceOrEnter =
                                event.key === ' ' || (event.key === 'Enter' && !event.shiftKey)
                            if (isSpaceOrEnter && !isComposing && dropSecondGit()) {
                                // The space is the one already left after git, and Enter runs nothing.
                                event.preventDefault()
                                event.preventBaseUIHandler()
                                isSecondGit = true
                            }
                            // Enter waits to know whether a view can show the line.
                            const isLineEnter = event.key === 'Enter' && !event.shiftKey && !isComposing
                            if (
                                isLineEnter &&
                                !isSecondGit &&
                                commandView.isPending &&
                                phase.kind === 'editing'
                            ) {
                                if (current && current.typedLine?.kind === 'run') {
                                    event.preventBaseUIHandler()
                                    commandView.holdEnter((view) => (view ? openView(view) : choose(current)))
                                }
                            }
                            // Tab fills a suggestion in a git command. Moving the focus on would close the box and lose
                            // the line. A question's buttons are reached with Tab.
                            const isLine = phase.kind === 'editing' || phase.kind === 'checking'
                            if (event.key === 'Tab' && !event.shiftKey && isGitMode && isLine) {
                                event.preventDefault()
                                event.preventBaseUIHandler()
                                if (tabRow) insert(tabRow.insertText, typed.replaceStart, typed.replaceEnd)
                            }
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
                    {phase.kind === 'question' || phase.kind === 'untrusted' ? (
                        <TypedCommandQuestion phase={phase} onCancel={editLine} onConfirm={confirm} />
                    ) : (
                        <>
                            {isGitMode ? (
                                <TypedCommandList tabRow={tabRow} onChoose={choose} />
                            ) : (
                                <SearchHighlight
                                    query={list.highlightQuery}
                                    mode={list.matchMode}
                                    isSearchFocused={isSearchFocused}
                                >
                                    <CommandSearchList
                                        isDisabled={(action) => list.currentRow(action).disabled}
                                        onChoose={choose}
                                    />
                                </SearchHighlight>
                            )}
                            {isDroppingHighlight && <span hidden ref={listRows} />}
                            {!isGitMode && groups.length === 0 && (!picker || commits.isCurrent) && (
                                <p className="px-2 py-3 text-center text-small text-ink-3">
                                    {step ? 'No matches' : 'No matching commands'}
                                </p>
                            )}
                            <ExplanationLine
                                id={explanationId}
                                text={runner.refusal ?? explanation}
                                command={isGitMode ? undefined : shown?.preview?.typedCommand}
                                showsCommand={commandCard && !isGitMode}
                            />
                        </>
                    )}
                </Autocomplete.Root>
            )}
        </Popover.Popup>
    )
}
