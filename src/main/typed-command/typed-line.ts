import { expandAliases, type ExpandedCommand } from '../../shared/typed-command/expand-aliases'
import { readGitCommand } from '../../shared/typed-command/read-git-command'
import { splitShellCommands } from '../../shared/typed-command/split-shell-commands'
import { scanLine } from '../../shared/typed-command/split-words'

export interface LineGitCommand extends ExpandedCommand {
    // A word of git's own options is filled in by the shell, so where the command works isn't known.
    hasUnknownOption: boolean
    // Any word is filled in by the shell, or xargs adds words.
    hasUnknownWord: boolean
    isFromXargs: boolean
}

/** The words after `git` of a line that runs without a shell. */
export function directArguments(text: string): string[] {
    return scanLine(text.trim(), { platform: process.platform })
        .words.slice(1)
        .map((word) => word.value)
}

/** Every git command of a typed line, with aliases expanded. */
export function lineGitCommands(
    text: string,
    aliases: ReadonlyMap<string, string>,
    gitCommandNames: ReadonlySet<string>
): LineGitCommand[] {
    const platform = process.platform
    const { commands } = splitShellCommands(scanLine(text.trim(), { platform }))
    const isGit = (program: string): boolean =>
        platform === 'win32' ? /^git(\.exe)?$/i.test(program) : program === 'git'
    // The words xargs is given, among them the git command it runs.
    const xargsWords = new Set(
        commands.flatMap(([program, ...words]) => (program.value === 'xargs' ? words : []))
    )
    return commands.flatMap(([program, ...words]) => {
        if (!isGit(program.value)) return []
        const typed = readGitCommand(words.map((word) => word.value))
        return {
            ...expandAliases(typed, aliases, gitCommandNames),
            hasUnknownOption: words.slice(0, typed.options.length).some((word) => word.hasExpansion),
            hasUnknownWord: xargsWords.has(program) || words.some((word) => word.hasExpansion),
            isFromXargs: xargsWords.has(program)
        }
    })
}

export function argumentsOf({ options, subcommand, subcommandArguments }: ExpandedCommand): string[] {
    return [...options, ...(subcommand === null ? [] : [subcommand]), ...subcommandArguments]
}
