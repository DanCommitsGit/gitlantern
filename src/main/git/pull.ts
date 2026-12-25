import type { CommandRecord } from '../../shared/command-record'
import type { GitAction } from '../../shared/git-actions'
import type { PullResult } from '../../shared/gitlantern-api'
import { runAction } from './run-action'
import { readGitOutput, type GitRepository } from './run-git'

// LC_ALL keeps git's messages in English, to match them below. An editor of ":" makes git keep a merge message or a
// rebase's list of commits as it is, instead of opening an editor.
const PULL_ENVIRONMENT = { LC_ALL: 'C', GIT_EDITOR: ':', GIT_SEQUENCE_EDITOR: ':' }

const DIVERGED_REFUSALS = [
    'fatal: Need to specify how to reconcile divergent branches.',
    'fatal: Not possible to fast-forward, aborting.'
]

/** True when git refused to pull because both sides have changes. */
export function isDivergedPullRefusal({
    exitCode,
    output
}: Pick<CommandRecord, 'exitCode' | 'output'>): boolean {
    return exitCode === 128 && output.split(/\r?\n/).some((line) => DIVERGED_REFUSALS.includes(line))
}

/** Runs a pull that brings in `pulledBranch`, without ever opening an editor. */
export async function runPull(
    repository: GitRepository,
    action: GitAction,
    pulledBranch: string | null,
    run: typeof runAction = runAction
): Promise<PullResult> {
    const record = await run(repository, action, { environment: PULL_ENVIRONMENT })
    if (pulledBranch === null || !isDivergedPullRefusal(record)) return { record, diverged: null }
    // The refused pull has already fetched the branch into FETCH_HEAD.
    const counts = await readGitOutput(repository, [
        'rev-list',
        '--left-right',
        '--count',
        'HEAD...FETCH_HEAD'
    ])
    const [ahead, behind] = counts.trim().split('\t').map(Number)
    return { record, diverged: { remoteBranch: pulledBranch, ahead, behind } }
}
