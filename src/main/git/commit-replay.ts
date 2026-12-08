import { COMMIT_REPLAY_HEAD_REFS, type CommitReplay } from '../../shared/git-actions'
import type { CommitReplayResult } from '../../shared/gitlantern-api'
import { runGit, type GitRepository } from './run-git'

// The isStopped and hasConflicts fields of CommitReplayResult.
export type ReplayStop = Pick<CommitReplayResult, 'isStopped' | 'hasConflicts'>

export async function readReplayStop(repository: GitRepository, replay: CommitReplay): Promise<ReplayStop> {
    const stopped = await runGit({
        ...repository,
        gitArguments: ['--no-optional-locks', 'rev-parse', '-q', '--verify', COMMIT_REPLAY_HEAD_REFS[replay]]
    })
    if (stopped.exitCode !== 0) return { isStopped: false, hasConflicts: false }

    const conflicted = await runGit({
        ...repository,
        gitArguments: ['--no-optional-locks', 'diff', '--name-only', '--diff-filter=U']
    })
    return { isStopped: true, hasConflicts: conflicted.stdout.toString().trim() !== '' }
}
