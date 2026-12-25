import { readTypedCommand } from './read-typed-command'
import type { TypedCommandState } from './typed-command-state'

// git diff, grep and config exit with 1 to answer no. A diff with --exit-code has printed the differences by then.
export function isNoAnswer({
    onlyReads,
    exitCode,
    output,
    text
}: Pick<TypedCommandState, 'onlyReads' | 'exitCode' | 'output' | 'text'>): boolean {
    if (!onlyReads || exitCode !== 1) return false
    if (output.trim() === '') return true
    const typed = readTypedCommand(text, { platform: 'win32' })
    if (typed.kind !== 'git' || typed.needsShell || typed.commands.length !== 1) return false
    const [{ subcommand, subcommandArguments }] = typed.commands
    return subcommand === 'diff' && subcommandArguments.includes('--exit-code')
}
