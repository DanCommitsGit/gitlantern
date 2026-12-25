import { readGitCommand, type GitCommand } from './read-git-command'
import { splitWords } from './split-words'

export interface ExpandedCommand extends GitCommand {
    // The command is an alias that starts with `!`, so a shell runs it. `subcommand` stays the alias name.
    isShellAlias: boolean
}

/**
 * Replaces git aliases by what they stand for, as git does. The keys of `aliases` are the alias names in lower case,
 * without `alias.`.
 */
export function expandAliases(
    command: GitCommand,
    aliases: ReadonlyMap<string, string>,
    gitCommandNames: ReadonlySet<string>
): ExpandedCommand {
    let expanded = command
    const seen = new Set<string>()
    while (expanded.subcommand !== null && !gitCommandNames.has(expanded.subcommand)) {
        const name = expanded.subcommand.toLowerCase()
        const value = aliases.get(name)
        // An alias that leads back to itself is left as it is.
        if (value === undefined || seen.has(name)) break
        if (value.startsWith('!')) return { ...expanded, isShellAlias: true }
        seen.add(name)
        // git splits an alias the same way on every system.
        const words = splitWords(value, { platform: 'linux' }).words.map((word) => word.value)
        const next = readGitCommand([...words, ...expanded.subcommandArguments])
        expanded = { ...next, options: [...expanded.options, ...next.options] }
    }
    return { ...expanded, isShellAlias: false }
}
