import type { FileChange } from '../repository-types'

export interface CommandName {
    name: string
    /** git's one-line summary, or what an alias runs. */
    description: string
    isAlias: boolean
}

export interface CommandFlag {
    // Such as --force, or --message= for a flag that needs a value.
    name: string
    description: string
    // Other spellings of the same flag, such as -f.
    sameAs: string[]
}

export interface CommandFlags {
    subcommands: string[]
    flags: CommandFlag[]
}

/** The names in a repository that a command can take as an argument. */
export interface SuggestionNames {
    branches: string[]
    // Each starts with the remote's name, such as origin/main.
    remoteBranches: string[]
    tags: string[]
    remotes: string[]
    stashes: { name: string; message: string }[]
    unstaged: FileChange[]
    staged: FileChange[]
}

export type SuggestionKind =
    | 'recent'
    | 'command'
    | 'alias'
    | 'subcommand'
    | 'flag'
    | 'choice'
    | 'branch'
    | 'tag'
    | 'remote'
    | 'stash'
    | 'file'

export interface Suggestion {
    text: string
    kind: SuggestionKind
    description: string
    insertText: string
}

export interface Suggestions {
    // The range of the typed line that insertText replaces.
    replaceStart: number
    replaceEnd: number
    items: Suggestion[]
}
