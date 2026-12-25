// The programs other than git that a command line would start.
import { isProgramSetting } from '../program-settings'
import type { ExpandedCommand } from './expand-aliases'
import { hasOption, isLongOption, operandsOf } from './option-words'

const TEXT_TOOLS = [
    'grep',
    'egrep',
    'fgrep',
    'sort',
    'uniq',
    'head',
    'tail',
    'wc',
    'cut',
    'tr',
    'cat',
    'sed',
    'awk',
    'less',
    'more',
    'xargs',
    'echo',
    'printf',
    'test',
    'true',
    'false'
]

/** `program` when it isn't a text tool used only to read, or else null. */
export function programStartedBy(program: string, words: string[], platform: string): string | null {
    const name = platform === 'win32' ? program.toLowerCase().replace(/\.exe$/, '') : program
    if (!TEXT_TOOLS.includes(name)) return program
    const writes =
        (name === 'sed' && hasOption(words, ['--in-place'], 'i')) ||
        (name === 'sort' && hasOption(words, ['--output', '--compress-program'], 'o')) ||
        (name === 'uniq' && operandsOf(words).length > 1) ||
        (name === 'awk' && words.some((word) => /system\s*\(|\|\s*getline|[|>]\s*["']|^-[fi]/.test(word)))
    return writes ? program : null
}

function firstWord(commandLine: string): string {
    return commandLine.replace(/^!/, '').trim().split(/\s+/)[0]
}

/** The value of the option at `index`: after its = or, when it has none, the next word. */
function valueOf(words: string[], index: number): string | null {
    const word = words[index]
    const equals = word.indexOf('=')
    return equals === -1 ? (words[index + 1] ?? null) : word.slice(equals + 1)
}

// git prints setting names with the section and variable in lower case and the subsection as it was written.
function listedName(name: string): string {
    const parts = name.split('.')
    parts[0] = parts[0].toLowerCase()
    parts[parts.length - 1] = parts[parts.length - 1].toLowerCase()
    return parts.join('.')
}

/** What to call the program a `name=value` setting starts, or null when it starts none. */
function settingProgram(setting: string, value: string | null): string | null {
    const name = listedName(setting)
    // Without a value the setting is true, and an unread environment variable can hold a program.
    const isAlias = name.startsWith('alias.')
    // An empty value clears the setting.
    if (value === '') return null
    if (!isAlias && !isProgramSetting(name, value ?? '!')) return null
    return value === null || (isAlias && !value.startsWith('!')) ? `the program in ${name}` : firstWord(value)
}

function fromSettings(words: string[]): string[] {
    const programs: (string | null)[] = []
    words.forEach((word, index) => {
        // clone also takes the setting in the same word.
        const attached = /^(?:--config=|-c)(.+)$/.exec(word)?.[1]
        if (attached !== undefined || word === '-c' || word === '--config') {
            const [name, ...value] = (attached ?? words[index + 1] ?? '').split('=')
            programs.push(settingProgram(name, value.length > 0 ? value.join('=') : 'true'))
        } else if (word === '--config-env' || word.startsWith('--config-env=')) {
            const setting = word === '--config-env' ? words[index + 1] : word.slice('--config-env='.length)
            programs.push(settingProgram((setting ?? '').split('=')[0], null))
        }
    })
    return programs.filter((program) => program !== null)
}

/** The programs named by an option of the subcommand. */
function fromArguments(subcommand: string | null, words: string[]): string[] {
    const programs: string[] = []
    const add = (commandLine: string | null, otherwise: string): void => {
        programs.push(commandLine ? firstWord(commandLine) : otherwise)
    }
    words.forEach((word, index) => {
        const takesPack = ['clone', 'fetch', 'pull', 'push', 'ls-remote', 'archive'].includes(
            subcommand ?? ''
        )
        if (
            takesPack &&
            (['--upload-pack', '--receive-pack', '--exec'].some((option) => isLongOption(word, option)) ||
                (subcommand === 'clone' && word === '-u'))
        )
            add(valueOf(words, index), 'another program')
        const runsFrom = subcommand === 'rebase' ? '--exec' : subcommand === 'difftool' ? '--extcmd' : null
        if (runsFrom !== null) {
            const short = /^-[^-]*?x(.*)$/.exec(word)
            if (short) add(short[1] || (words[index + 1] ?? null), 'another program')
            else if (isLongOption(word, runsFrom)) add(valueOf(words, index), 'another program')
        }
        if (subcommand === 'grep') {
            const short = /^-[^-]*?O(.*)$/.exec(word)
            if (short) add(short[1], 'your pager')
            else if (isLongOption(word, '--open-files-in-pager'))
                add(word.split('=')[1] ?? null, 'your pager')
        }
        const address = /(?:^|=)ext::(.*)$/.exec(word)
        if (address) add(address[1], 'another program')
    })
    if (subcommand === 'bisect' && words[0] === 'run') add(words[1] ?? null, 'another program')
    if (subcommand === 'submodule') {
        const operands = operandsOf(words)
        if (operands[0] === 'foreach') add(operands[1] ?? null, 'another program')
    }
    if (subcommand === 'filter-branch') programs.push('the filter-branch filters')
    return programs
}

export function programsStartedByGit(command: ExpandedCommand): string[] {
    const { options, subcommand, subcommandArguments } = command
    const execPaths = options
        .filter((option) => option.startsWith('--exec-path='))
        .map((option) => `the programs in ${option.slice('--exec-path='.length)}`)
    return [
        ...fromSettings(options),
        ...execPaths,
        ...(subcommand === 'clone' ? fromSettings(subcommandArguments) : []),
        ...fromArguments(subcommand, subcommandArguments)
    ]
}
