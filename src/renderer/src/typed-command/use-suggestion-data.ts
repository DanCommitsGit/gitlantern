import { useCallback, useEffect, useRef, useState } from 'react'
import type { TypedCommandContext } from '../../../shared/gitlantern-api'
import type {
    CommandFlags,
    CommandName,
    SuggestionNames
} from '../../../shared/typed-command/suggestion-types'

const NO_FLAGS: CommandFlags = { subcommands: [], flags: [] }
export const NO_NAMES: SuggestionNames = {
    branches: [],
    remoteBranches: [],
    tags: [],
    remotes: [],
    stashes: [],
    unstaged: [],
    staged: []
}

export interface FlagsRequest {
    command: string
    subcommand: string | null
}

const keyOf = ({ command, subcommand }: FlagsRequest): string => `${command}\0${subcommand ?? ''}`

export interface SuggestionData {
    context: TypedCommandContext | null
    commands: CommandName[]
    names: SuggestionNames
    // The flags read so far. A command whose flags haven't arrived has none.
    flagsOf(command: string, subcommand: string | null): CommandFlags
    readFlags(requests: FlagsRequest[]): void
}

/**
 * What the box suggests from. A read that is slow or fails leaves its part empty.
 *
 * `ranCommandId` changes when a command has run, so the data is read again.
 */
export function useSuggestionData(
    hasRepository: boolean,
    isGitMode: boolean,
    ranCommandId: string | null
): SuggestionData {
    const [context, setContext] = useState<TypedCommandContext | null>(null)
    const [commands, setCommands] = useState<CommandName[]>([])
    const [names, setNames] = useState(NO_NAMES)
    const [flags, setFlags] = useState<ReadonlyMap<string, CommandFlags>>(new Map())
    const requested = useRef(new Set<string>())

    // The command names are also read for the list outside git mode.
    useEffect(() => {
        if (!hasRepository) return
        window.api.readTypedCommandNames().then(setCommands, () => {})
    }, [hasRepository, isGitMode, ranCommandId])

    useEffect(() => {
        if (!hasRepository || !isGitMode) return
        window.api.readTypedCommandContext().then(setContext, () => {})
        window.api.readTypedCommandArguments().then(setNames, () => {})
    }, [hasRepository, isGitMode, ranCommandId])

    const readFlags = useCallback(
        (requests: FlagsRequest[]): void => {
            if (!hasRepository) return
            for (const request of requests) {
                const key = keyOf(request)
                if (requested.current.has(key)) continue
                requested.current.add(key)
                window.api.readTypedCommandFlags(request.command, request.subcommand).then(
                    (read) => setFlags((previous) => new Map(previous).set(key, read)),
                    () => requested.current.delete(key)
                )
            }
        },
        [hasRepository]
    )

    const flagsOf = useCallback(
        (command: string, subcommand: string | null) => flags.get(keyOf({ command, subcommand })) ?? NO_FLAGS,
        [flags]
    )

    return { context, commands, names, flagsOf, readFlags }
}
