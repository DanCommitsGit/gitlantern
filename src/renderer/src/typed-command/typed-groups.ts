import type { CommandView } from '../../../shared/typed-command/command-view'
import type { Suggestion, SuggestionKind } from '../../../shared/typed-command/suggestion-types'
import type { ActionGroup } from '../command-search/match-actions'
import type { SearchAction } from '../command-search/search-action'
import { viewRowExplanation, viewRowLabel } from './view-rows'

const HEADINGS: Record<SuggestionKind, string> = {
    recent: 'Recent',
    command: 'Commands',
    alias: 'Commands',
    subcommand: 'Commands',
    flag: 'Options',
    choice: 'Options',
    branch: 'Branches',
    tag: 'Tags',
    remote: 'Remotes',
    stash: 'Stashes',
    file: 'Files'
}

interface TypedRows {
    // Null when there is nothing to run.
    run: { line: string; disabledReason: string | null; isChecking: boolean } | null
    // Listed above Run, which it takes Enter from.
    view: CommandView | null
    buttons: readonly SearchAction[]
    suggestions: readonly Suggestion[]
}

/** The rows of git mode, in the order they are listed. */
export function typedGroups({ run, view, buttons, suggestions }: TypedRows): ActionGroup[] {
    const groups: ActionGroup[] = []
    if (run) {
        const row: SearchAction = {
            id: 'typed-run',
            label: run.line,
            heading: '',
            preview: null,
            disabled: run.disabledReason !== null,
            note: run.disabledReason ?? undefined,
            typedLine: { kind: 'run', isChecking: run.isChecking, hasEnterHint: view === null }
        }
        const items: SearchAction[] = [row]
        if (view) {
            const label = viewRowLabel(view)
            items.unshift({
                id: 'typed-view',
                label,
                heading: '',
                preview: null,
                explanation: viewRowExplanation(view),
                typedLine: { kind: 'view', view }
            })
        }
        groups.push({ value: 'run', items })
    }
    if (buttons.length > 0) groups.push({ value: 'buttons', items: [...buttons] })
    for (const suggestion of suggestions) {
        const heading = HEADINGS[suggestion.kind]
        const row: SearchAction = {
            id: `suggestion-${suggestion.kind}-${suggestion.text}`,
            label: suggestion.text,
            heading,
            preview: null,
            explanation: suggestion.description,
            typedLine: { kind: 'suggestion', suggestion }
        }
        const group = groups.find((candidate) => candidate.value === heading)
        if (group) group.items.push(row)
        else groups.push({ value: heading, items: [row] })
    }
    return groups
}

/** The suggestion Tab fills in: the highlighted one, or the first listed when Run or the view's row is highlighted. */
export function tabSuggestion(groups: ActionGroup[], highlighted: SearchAction | null): Suggestion | null {
    const isSuggestion = (row: SearchAction | undefined): boolean => row?.typedLine?.kind === 'suggestion'
    let row: SearchAction | undefined
    if (isSuggestion(highlighted ?? undefined)) row = highlighted ?? undefined
    else if (highlighted?.typedLine !== undefined) {
        row = groups.flatMap((group) => group.items).find(isSuggestion)
    }
    return row?.typedLine?.kind === 'suggestion' ? row.typedLine.suggestion : null
}
