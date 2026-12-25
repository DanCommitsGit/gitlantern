import { useContext, useEffect, useMemo } from 'react'
import type { RepositoryStatus } from '../../../shared/repository-types'
import { commandView, type CommandView } from '../../../shared/typed-command/command-view'
import { lineEffect } from '../../../shared/typed-command/line-effect'
import { readTypedCommand } from '../../../shared/typed-command/read-typed-command'
import { situationOf } from '../../../shared/typed-command/situation-of'
import { suggest } from '../../../shared/typed-command/suggest'
import type { Suggestions } from '../../../shared/typed-command/suggestion-types'
import { exactRows } from '../command-search/exact-rows'
import { labelRow } from '../command-search/label-row'
import type { ActionGroup } from '../command-search/match-actions'
import type { SearchAction } from '../command-search/search-action'
import { RepositoryLockContext } from '../repository-lock'
import { typedGroups } from './typed-groups'
import { isOnlyGit, isTypedCommand, NO_REPOSITORY_REASON, problemText } from './typed-line-text'
import type { FlagsRequest, SuggestionData } from './use-suggestion-data'
import { isSameAsView } from './view-rows'

interface TypedGroupsRequest {
    query: string
    cursor: number
    actions: readonly SearchAction[]
    data: SuggestionData
    // Null without a repository.
    status: RepositoryStatus | null
    hasRepository: boolean
    isChecking: boolean
    // The view that shows what the line asks for.
    view: CommandView | null
}

export interface TypedGroups {
    groups: ActionGroup[]
    // What the line would do, for the bottom line.
    explanation: string | null
    // Set when the line clones and no repository is open, so Run opens the Clone dialog.
    cloneUrl: string | null
    // The range of the line that a suggestion replaces.
    replaceStart: number
    replaceEnd: number
}

/** The rows of git mode. Empty outside it. */
export function useTypedGroups({
    query,
    cursor,
    actions,
    data,
    status,
    hasRepository,
    isChecking,
    view
}: TypedGroupsRequest): TypedGroups {
    const lockReason = useContext(RepositoryLockContext)
    const { context, commands, names, flagsOf, readFlags } = data
    const { platform } = window.api
    const isGitMode = isTypedCommand(query, { platform })

    const { suggestions, flagsRequests } = useMemo(() => {
        const flagsRequests: FlagsRequest[] = []
        const suggestions: Suggestions = isGitMode
            ? suggest({
                  platform,
                  text: query,
                  cursor,
                  commands,
                  names,
                  recentCommands: context?.recentCommands ?? [],
                  flagsOf: (command, subcommand) => {
                      flagsRequests.push({ command, subcommand })
                      return flagsOf(command, subcommand)
                  }
              })
            : { replaceStart: 0, replaceEnd: 0, items: [] }
        return { suggestions, flagsRequests }
    }, [isGitMode, platform, query, cursor, commands, names, context, flagsOf])

    useEffect(() => readFlags(flagsRequests), [readFlags, flagsRequests])

    return useMemo(() => {
        const { replaceStart, replaceEnd, items } = suggestions
        if (!isGitMode) return { groups: [], explanation: null, cloneUrl: null, replaceStart, replaceEnd }
        const typed = readTypedCommand(query, { platform })
        const localView = typed.kind === 'git' ? commandView(typed) : null
        const cloneUrl = !hasRepository && localView?.kind === 'clone' ? localView.url : null

        let disabledReason: string | null
        if (typed.kind === 'problem') disabledReason = problemText(typed)
        else if (hasRepository) disabledReason = lockReason
        else disabledReason = cloneUrl === null ? NO_REPOSITORY_REASON : null

        const effect =
            context && status
                ? lineEffect(query, {
                      platform,
                      aliases: new Map(Object.entries(context.aliases)),
                      gitCommandNames: new Set(context.gitCommandNames),
                      situation: situationOf(status, context.isBisecting)
                  })
                : null

        const isEmpty = isOnlyGit(query, { platform })
        let buttons = exactRows(actions, query)
        const named = isEmpty ? null : labelRow(actions, query, commands)
        if (named) {
            const others = buttons.filter((button) => button.id !== named.row.id)
            buttons = named.isWholeLabel ? [named.row, ...others] : [...others, named.row]
        }

        if (view) buttons = buttons.filter((button) => !isSameAsView(view, button.id))

        return {
            groups: typedGroups({
                view,
                run: isEmpty || named?.isWholeLabel ? null : { line: query, disabledReason, isChecking },
                buttons,
                suggestions: items
            }),
            explanation: effect?.explanation ?? null,
            cloneUrl,
            replaceStart,
            replaceEnd
        }
    }, [
        isGitMode,
        query,
        platform,
        hasRepository,
        lockReason,
        context,
        status,
        actions,
        isChecking,
        view,
        suggestions,
        commands
    ])
}
