import type { CommandRecord } from '../../shared/command-record'
import type { GitAction } from '../../shared/git-actions'
import type { OperationKind } from '../../shared/repository-types'
import { KEEP_COMMENT_LINES_SETTINGS, SQUASH_COMMENTS_EDITOR } from './git-comments'
import { runAction, type RunActionOptions } from './run-action'
import type { GitRepository } from './run-git'

/** Runs `--continue`, keeping message lines that start with "#", except in the message git writes for a squash. */
export function continueKeepingComments(
    repository: GitRepository,
    kind: OperationKind,
    action: GitAction,
    options: RunActionOptions
): Promise<CommandRecord> {
    // Cherry-pick and revert only follow commit.cleanup for a message they open in the editor.
    const edit = kind === 'cherry-pick' || kind === 'revert' ? ['--edit'] : []
    return runAction(
        repository,
        {
            ...action,
            gitArguments: [...KEEP_COMMENT_LINES_SETTINGS, ...action.gitArguments, ...edit],
            environment: undefined,
            differsFromTyped: true
        },
        {
            ...options,
            environment: { GIT_EDITOR: kind === 'rebase' ? SQUASH_COMMENTS_EDITOR : 'true' }
        }
    )
}
