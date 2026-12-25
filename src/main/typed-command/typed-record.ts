import { stripVTControlCharacters } from 'node:util'
import type { CommandRecord } from '../../shared/command-record'
import { formatCommand } from '../../shared/git-actions'
import type { TypedCommandState } from '../../shared/typed-command/typed-command-state'
import { prepareGit, type GitRepository } from '../git/run-git'
import { maskSecrets } from './mask-secrets'

/** The command history's entry for a typed line. `ranArguments` is null for a line a shell ran. */
export function typedRecord(
    repository: GitRepository,
    state: Pick<TypedCommandState, 'text' | 'output' | 'exitCode'>,
    ranArguments: { gitArguments: string[]; isChanged: boolean } | null,
    failure: string | null
): CommandRecord {
    const typedCommand = maskSecrets(state.text)
    const shown = (gitArguments: string[]): string => maskSecrets(formatCommand(gitArguments))
    return {
        typedCommand,
        ranCommand: ranArguments?.isChanged ? shown(ranArguments.gitArguments) : typedCommand,
        exactCommand:
            ranArguments === null
                ? typedCommand
                : shown(prepareGit({ ...repository, gitArguments: ranArguments.gitArguments }).fullArguments),
        differsFromTyped: ranArguments?.isChanged === true,
        // A stopped command has no exit code.
        exitCode: state.exitCode ?? 1,
        output: failure ?? maskSecrets(stripVTControlCharacters(state.output).trim()),
        finishedAt: Date.now()
    }
}
