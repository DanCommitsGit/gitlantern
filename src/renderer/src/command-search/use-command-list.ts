import { useEffect, useMemo, useState } from 'react'
import type { MatchMode } from '../../../shared/text-search'
import type { CommandName } from '../../../shared/typed-command/suggestion-types'
import { useNameValidity } from '../use-name-validity'
import {
    groupByHeading,
    matchActions,
    matchChoices,
    type ActionGroup,
    type ActionMatches
} from './match-actions'
import { readSearchActions } from './read-search-actions'
import type { CommitPicker, SearchAction } from './search-action'
import { gitCommandRow, TYPE_GIT_COMMAND_ROW } from './typed-command-rows'
import { useCommitPicker } from './use-commit-picker'
import { subscribeToCommitState } from './use-commit-search-actions'
import { menuDetails, searchActions } from './use-search-actions'

/** Every row of the box's list. Not for calling while React renders. */
export const readBoxActions = (): SearchAction[] => [...readSearchActions(), TYPE_GIT_COMMAND_ROW]

interface CommandList {
    actions: SearchAction[]
    stepId: string | null
    setStepId(id: string | null): void
    step: SearchAction | undefined
    picker: CommitPicker | undefined
    commits: ReturnType<typeof useCommitPicker>
    groups: ActionGroup[]
    matchMode: MatchMode
    highlightQuery: string
    // Nothing typed and loose matches start with no row highlighted.
    isUnpicked: boolean
    listKey: SearchAction[] | readonly SearchAction[] | string
    currentRow(action: SearchAction): SearchAction
}

/** The list of the app's actions, and the lists of choices or commits some of them open. */
export function useCommandList(
    query: string,
    gitCommands: CommandName[],
    actionsAtOpening: SearchAction[]
): CommandList {
    // Read before the box opens, and again only when a component with rows mounts or unmounts, so a change of status
    // doesn't move the rows under the highlight.
    const [actions, setActions] = useState(actionsAtOpening)
    // The row whose choices are listed in place of the commands.
    const [stepId, setStepId] = useState<string | null>(null)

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
        if (step) return matchChoices(step, query)
        const found = matchActions(rows, query)
        const isMatched = found.actions.length > 0 && found.matchMode === 'words'
        const commandRow = isMatched ? null : gitCommandRow(gitCommands, query)
        return commandRow ? { actions: [commandRow], matchMode: 'words', highlightQuery: '' } : found
    }, [commitRows, commitList, step, rows, query, gitCommands])
    const newBranchName = matches.actions.find((action) => action.newBranchName)?.newBranchName ?? ''
    // The create row stays while git is asked, so the highlight doesn't move to another row and back.
    const isNameRefused = useNameValidity(newBranchName, window.api.isValidBranchName) === false
    const groups = useMemo(
        () => groupByHeading(matches.actions.filter((action) => !(isNameRefused && action.newBranchName))),
        [matches, isNameRefused]
    )

    useEffect(() => {
        const readAgain = (): void => setActions(readBoxActions())
        const unsubscribeActions = searchActions.subscribe(readAgain)
        const unsubscribeDetails = menuDetails.subscribe(readAgain)
        return () => {
            unsubscribeActions()
            unsubscribeDetails()
        }
    }, [])

    // Draws the box again when a commit's row may have changed.
    const [, setCommitStateCount] = useState(0)
    useEffect(
        () => (picker ? subscribeToCommitState(() => setCommitStateCount((count) => count + 1)) : undefined),
        [picker]
    )

    return {
        actions,
        stepId,
        setStepId,
        step,
        picker,
        commits,
        groups,
        matchMode: matches.matchMode,
        highlightQuery: matches.highlightQuery,
        isUnpicked: query.trim() === '' || matches.matchMode === 'fuzzy',
        // The commits of each search are a new list, so a highlighted position never carries over to other commits.
        listKey: picker ? `${stepId} ${commitList?.search}` : rows,
        // A commit's row as things are now, which the listed row may trail.
        currentRow: (action: SearchAction): SearchAction =>
            picker && action.commit ? picker.rowFor(action.commit) : action
    }
}
