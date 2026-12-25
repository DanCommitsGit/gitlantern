import { readGitCommand } from '../../shared/typed-command/read-git-command'

const INPUT_FLAG = /^(--stdin|--stdin-paths|--pathspec-from-file=-)$/
const BATCH_FLAG = /^--batch(-check|-command)?($|=)/
// Commands that read a message from stdin when their message file is `-`.
const TAKES_MESSAGE_FILE = ['commit', 'tag', 'notes', 'commit-tree']
const AM_OPERATION = /^(--continue|--resolved|-r|--skip|--abort|--quit|--show-current-patch($|=))/
const APPLY_OPTIONS_WITH_VALUE = [
    '-p',
    '-C',
    '--exclude',
    '--include',
    '--directory',
    '--whitespace',
    '--build-fake-ancestor'
]
const OPTIONS_WITH_VALUE: Record<string, string[]> = {
    apply: APPLY_OPTIONS_WITH_VALUE,
    am: [...APPLY_OPTIONS_WITH_VALUE, '--patch-format', '--quoted-cr'],
    'interpret-trailers': ['--trailer', '--where', '--if-exists', '--if-missing']
}

function hasMessageFromInput(options: string[]): boolean {
    return options.some(
        (option, index) =>
            /^(--file=-|-[a-zA-Z]*F-)$/.test(option) ||
            (option === '-' && /^(--file|-[a-zA-Z]*F)$/.test(options[index - 1] ?? ''))
    )
}

// Whether there is a word that is neither an option, an option's value nor `-`.
function hasNamedArgument(command: string, commandArguments: string[]): boolean {
    const withValue = OPTIONS_WITH_VALUE[command] ?? []
    for (let index = 0; index < commandArguments.length; index++) {
        const argument = commandArguments[index]!
        if (argument === '--') return index + 1 < commandArguments.length
        if (withValue.includes(argument)) index++
        else if (!argument.startsWith('-')) return true
    }
    return false
}

/** Whether a git command waits for input without printing a prompt. */
export function readsInput(gitArguments: string[]): boolean {
    const { subcommand, subcommandArguments } = readGitCommand(gitArguments)
    if (subcommand === null) return false
    const pathsAt = subcommandArguments.indexOf('--')
    const options = pathsAt === -1 ? subcommandArguments : subcommandArguments.slice(0, pathsAt)
    if (options.some((option) => option === '-h' || option.startsWith('--help'))) return false
    if (
        options.some(
            (option, index) =>
                INPUT_FLAG.test(option) || (option === '-' && options[index - 1] === '--pathspec-from-file')
        )
    ) {
        return true
    }
    // With --batch-all-objects, cat-file lists every object instead of reading their names.
    if (options.some((option) => BATCH_FLAG.test(option)) && !options.includes('--batch-all-objects')) {
        return true
    }
    if (TAKES_MESSAGE_FILE.includes(subcommand)) return hasMessageFromInput(options)

    switch (subcommand) {
        // The two file names of mailinfo are where it writes.
        case 'mailinfo':
        case 'patch-id':
        case 'stripspace':
        case 'mktree':
        case 'mktag':
        case 'unpack-objects':
        case 'fast-import':
            return true
        case 'credential':
            return ['fill', 'approve', 'reject'].includes(options[0] ?? '')
        case 'blame':
            return options.some(
                (option, index) =>
                    option === '--contents=-' || (option === '-' && options[index - 1] === '--contents')
            )
        case 'am':
            if (options.some((option) => AM_OPERATION.test(option))) return false
            return !hasNamedArgument(subcommand, subcommandArguments)
        case 'apply':
            return options.includes('-') || !hasNamedArgument(subcommand, subcommandArguments)
        case 'interpret-trailers':
            return !hasNamedArgument(subcommand, subcommandArguments)
        default:
            return false
    }
}
