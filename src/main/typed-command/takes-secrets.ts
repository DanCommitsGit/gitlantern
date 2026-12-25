import { readGitCommand } from '../../shared/typed-command/read-git-command'
import type { TypedCommandOptions } from './typed-command-run'

// `git credential` and the credential programs, anywhere in a line.
const CREDENTIAL_WORD = /(^|\s)credential(-[\w-]+)?($|[\s;|&)])/

/** Whether what is typed into the command's input can be a password. */
export function takesSecrets(command: TypedCommandOptions['command']): boolean {
    if (command.kind === 'shell') return CREDENTIAL_WORD.test(command.text)
    return /^credential($|-)/.test(readGitCommand(command.gitArguments).subcommand ?? '')
}
