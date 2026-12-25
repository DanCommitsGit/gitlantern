export interface GitCommand {
    // git's own options before the subcommand, as typed, with their separate values.
    options: string[]
    subcommand: string | null
    subcommandArguments: string[]
}

const OPTIONS_WITH_A_SEPARATE_VALUE = [
    '-C',
    '-c',
    '--git-dir',
    '--work-tree',
    '--namespace',
    '--config-env',
    '--attr-source'
]

/** Reads the words that follow `git`. */
export function readGitCommand(words: string[]): GitCommand {
    let index = 0
    while (index < words.length && words[index].startsWith('-')) {
        index += OPTIONS_WITH_A_SEPARATE_VALUE.includes(words[index]) ? 2 : 1
    }
    return {
        options: words.slice(0, index),
        subcommand: words[index] ?? null,
        subcommandArguments: words.slice(index + 1)
    }
}
