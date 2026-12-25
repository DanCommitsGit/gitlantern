import { testGitPath } from '../git/test-repository'
import { startTypedCommand, type TypedCommandOptions, type TypedCommandRun } from './typed-command-run'

export function start(
    repositoryPath: string,
    command: string | string[],
    options: Partial<TypedCommandOptions> = {}
): TypedCommandRun {
    return startTypedCommand({
        repository: { gitPath: testGitPath(), repositoryPath },
        command: Array.isArray(command)
            ? { kind: 'direct', text: `git ${command.join(' ')}`, gitArguments: command }
            : { kind: 'shell', text: command },
        keep: 'end',
        readsInput: false,
        onChange: () => {},
        ...options
    })
}
