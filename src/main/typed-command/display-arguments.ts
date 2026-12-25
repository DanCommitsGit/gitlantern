import { readGitCommand, type GitCommand } from '../../shared/typed-command/read-git-command'

// A typed color, quiet, progress or machine-readable choice, or an output file, which colors would end up in.
const OWN_CHOICE =
    /^(--(no-)?color($|=|-words)|--porcelain($|=)|--(no-)?progress$|--quiet$|--output($|=)|-[a-zA-Z0-9]*[qz][a-zA-Z0-9]*$)/

const OTHER_REFLOG_COMMANDS = ['expire', 'delete', 'exists', 'drop', 'list', 'write', 'migrate']

const SHORTLOG_OPTIONS_WITH_VALUE = [
    '--group',
    '--since',
    '--after',
    '--until',
    '--before',
    '--author',
    '--grep',
    '--max-count'
]
// Options that say which commits to read.
const CHOOSES_COMMITS = /^--(all|branches|tags|remotes|stdin)($|=)/

// Whether `words`, the ones before any `--`, name no commits.
function namesNoCommits(words: string[]): boolean {
    for (let index = 0; index < words.length; index++) {
        const word = words[index]!
        if (SHORTLOG_OPTIONS_WITH_VALUE.includes(word)) index++
        else if (!word.startsWith('-') || CHOOSES_COMMITS.test(word)) return false
    }
    return true
}

// With its input piped, shortlog without a revision reads a log from it, where in a terminal it reads HEAD's.
function withShortlogRevision(gitArguments: string[]): string[] {
    const { subcommand, subcommandArguments } = readGitCommand(gitArguments)
    if (subcommand !== 'shortlog') return gitArguments
    const pathsAt = subcommandArguments.indexOf('--')
    const end = pathsAt === -1 ? subcommandArguments.length : pathsAt
    if (!namesNoCommits(subcommandArguments.slice(0, end))) return gitArguments
    const insertAt = gitArguments.length - subcommandArguments.length + end
    return [...gitArguments.slice(0, insertAt), 'HEAD', ...gitArguments.slice(insertAt)]
}

interface Addition {
    /** git's own options, which go before the subcommand. */
    options?: string[]
    /** How many of the subcommand's words the flag goes after. */
    after?: number
    flag?: string
}

function additionFor({ subcommand, subcommandArguments }: GitCommand): Addition | null {
    const color = '--color=always'
    switch (subcommand) {
        case 'log':
        case 'show':
        case 'diff':
        case 'branch':
        case 'grep':
            return { flag: color }
        case 'status':
            return { options: ['-c', 'color.status=always'] }
        case 'stash':
            if (subcommandArguments[0] === 'list') return { after: 1, flag: color }
            // --color would replace the file summary that `stash show` prints with a patch.
            if (subcommandArguments[0] === 'show') return { options: ['-c', 'color.diff=always'] }
            return null
        case 'reflog': {
            const word = subcommandArguments.find((argument) => !argument.startsWith('-'))
            if (word !== undefined && OTHER_REFLOG_COMMANDS.includes(word)) return null
            return { after: subcommandArguments[0] === 'show' ? 1 : 0, flag: color }
        }
        case 'fetch':
        case 'pull':
        case 'push':
        case 'clone':
            return { flag: '--progress' }
        default:
            return null
    }
}

function withColorOrProgress(gitArguments: string[], isColorOff: boolean): string[] {
    const command = readGitCommand(gitArguments)
    const { options, subcommand, subcommandArguments } = command
    const pathsAt = subcommandArguments.indexOf('--')
    const choices = pathsAt === -1 ? subcommandArguments : subcommandArguments.slice(0, pathsAt)
    const addition = additionFor(command)
    const hasOwnChoice =
        options.some((option) => option.startsWith('color.')) ||
        choices.some((argument) => OWN_CHOICE.test(argument))
    if (subcommand === null || addition === null || hasOwnChoice) return gitArguments
    if (isColorOff && addition.flag !== '--progress') return gitArguments
    const { options: addedOptions = [], after = 0, flag } = addition
    return [
        ...options,
        ...addedOptions,
        subcommand,
        ...subcommandArguments.slice(0, after),
        ...(flag === undefined ? [] : [flag]),
        ...subcommandArguments.slice(after)
    ]
}

/**
 * The arguments of a typed command that runs without a shell, with what a terminal would add: colors, progress, and
 * HEAD for a shortlog that names no commits. `isChanged` says whether anything was added.
 */
export function forDisplay(
    gitArguments: string[],
    { isColorOff = false }: { isColorOff?: boolean } = {}
): { gitArguments: string[]; isChanged: boolean } {
    const shown = withShortlogRevision(withColorOrProgress(gitArguments, isColorOff))
    return { gitArguments: shown, isChanged: shown.length !== gitArguments.length }
}
