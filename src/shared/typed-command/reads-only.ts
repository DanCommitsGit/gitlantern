// The commands and option forms that are certain to change nothing. Anything not listed counts as changing something.
import { isLongOption, operandsOf } from './option-words'
import type { GitCommand } from './read-git-command'

const ALWAYS_READ = new Set([
    'log',
    'show',
    'diff',
    'status',
    'blame',
    'grep',
    'shortlog',
    'describe',
    'rev-parse',
    'rev-list',
    'ls-files',
    'ls-tree',
    'ls-remote',
    'cat-file',
    'name-rev',
    'merge-base',
    'range-diff',
    'for-each-ref',
    'show-ref',
    'whatchanged',
    'version',
    'help',
    'var',
    'count-objects',
    'fsck',
    'check-ignore',
    'check-attr',
    'cherry',
    'diff-tree',
    'diff-index',
    'diff-files'
])

/** True when a word makes a reading command write a file or start a program. */
function hasWritingOption(subcommand: string, words: string[]): boolean {
    return words.some(
        (word) =>
            isLongOption(word, '--output') ||
            (subcommand === 'fsck' && isLongOption(word, '--lost-found')) ||
            (subcommand === 'ls-remote' && isLongOption(word, '--upload-pack')) ||
            (subcommand === 'grep' && (/^-[^-]*O/.test(word) || isLongOption(word, '--open-files-in-pager')))
    )
}

const BRANCH_LIST_MODES = [
    '--list',
    '-l',
    '--contains',
    '--no-contains',
    '--merged',
    '--no-merged',
    '--points-at'
]
const BRANCH_READ_OPTIONS = [
    '--all',
    '--remotes',
    '--verbose',
    '--show-current',
    '--sort',
    '--format',
    '--color',
    '--no-color',
    '--column',
    '--no-column',
    '--abbrev',
    '--ignore-case',
    '--omit-empty'
]
const TAG_READ_OPTIONS = ['--sort', '--format', '--color', '--column', '--no-column', '--ignore-case', '-i']

// branch and tag make a ref from a bare name, so names are only allowed beside an option that lists.
function isListing(
    words: string[],
    readOptions: string[],
    shortOptions: RegExp,
    needsNoName: boolean
): boolean {
    const names = words.map((word) => word.split('=')[0])
    const listsNames = names.some((name) => BRANCH_LIST_MODES.includes(name) || /^-n\d*$/.test(name))
    const onlyReadOptions = words.every((word, index) => {
        if (!word.startsWith('-')) return true
        const name = names[index]
        return BRANCH_LIST_MODES.includes(name) || readOptions.includes(name) || shortOptions.test(word)
    })
    return (
        onlyReadOptions &&
        (listsNames || (needsNoName && operandsOf(words, ['--sort', '--format']).length === 0))
    )
}

const CONFIG_OPTIONS = [
    '--global',
    '--system',
    '--local',
    '--worktree',
    '--show-origin',
    '--show-scope',
    '--show-names',
    '--null',
    '-z',
    '--name-only',
    '--includes',
    '--no-includes',
    '--type',
    '--bool',
    '--int',
    '--path',
    '--default',
    '--all',
    '--regexp',
    '--value',
    '--fixed-value'
]
const CONFIG_READ_OPTIONS = ['--get', '--get-all', '--get-regexp', '--get-urlmatch', '--list', '-l']
const CONFIG_OPTIONS_WITH_VALUE = ['-f', '--file', '--blob', '--type', '--default', '--value']

function readsConfig(words: string[]): boolean {
    const options = words.filter((word) => word.startsWith('-')).map((word) => word.split('=')[0])
    const known = [...CONFIG_OPTIONS, ...CONFIG_READ_OPTIONS, ...CONFIG_OPTIONS_WITH_VALUE]
    if (!options.every((option) => known.includes(option))) return false
    if (options.some((option) => CONFIG_READ_OPTIONS.includes(option))) return true
    const operands = operandsOf(words, CONFIG_OPTIONS_WITH_VALUE)
    // A single name such as user.name reads its value.
    return ['get', 'list'].includes(operands[0]) || (operands.length === 1 && operands[0].includes('.'))
}

export function readsOnly({ options, subcommand, subcommandArguments: words }: GitCommand): boolean {
    if (subcommand === null)
        return options.every((option) => /^(--version|-v|--help|-h|--no-pager|-P)$/.test(option))
    if (words.length === 1 && (words[0] === '-h' || words[0] === '--help')) return true
    if (hasWritingOption(subcommand, words)) return false
    if (ALWAYS_READ.has(subcommand)) return true
    const [first, second] = words
    switch (subcommand) {
        case 'branch':
            return isListing(words, BRANCH_READ_OPTIONS, /^-[arvli]+$/, true)
        case 'tag':
            return isListing(words, TAG_READ_OPTIONS, /^-n\d*$/, true)
        case 'remote': {
            const rest = words.filter((word) => word !== '-v' && word !== '--verbose')
            return rest.length === 0 || rest[0] === 'show' || rest[0] === 'get-url'
        }
        case 'stash':
            return first === 'list' || first === 'show'
        case 'reflog':
            return first === undefined || first === 'show'
        case 'config':
            return readsConfig(words)
        case 'worktree':
            return first === 'list'
        case 'bisect':
            return (
                first === 'log' ||
                ((first === 'visualize' || first === 'view') &&
                    (second === undefined || second.startsWith('-')))
            )
        case 'submodule':
            return first === 'status'
        case 'notes':
            return first === undefined || first === 'list' || first === 'show'
        default:
            return false
    }
}
