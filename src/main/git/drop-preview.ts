import type { DropPreview } from '../../shared/rewrite-types'
import { planDrop } from './drop-plan'
import { needsStash } from './move-to-commit'
import { readCommitsToRebuild } from './rewrite-commits'
import { readGitOutput, type GitRepository } from './run-git'
import { writeTrees } from './tree-changes'

/** What dropping the commit would run into. Moves no ref and touches no file. */
export async function readDropPreview(repository: GitRepository, commitHash: string): Promise<DropPreview> {
    const headHash = (await readGitOutput(repository, ['rev-parse', 'HEAD'])).trim()
    const commits = await readCommitsToRebuild(repository, commitHash, headHash)
    const plan = await planDrop(repository, commits, headHash)
    if (plan.kind === 'no-commits') return { expectedConflicts: [], willStash: false }
    if (plan.kind === 'clean') {
        const [headTree] = await writeTrees(repository, [plan.headTree], headHash.length)
        return { expectedConflicts: [], willStash: await needsStash(repository, headHash, headTree) }
    }
    // git's rebase stashes any change to a tracked file.
    const changes = await readGitOutput(repository, [
        '--no-optional-locks',
        'status',
        '--porcelain',
        '--untracked-files=no'
    ])
    return { expectedConflicts: plan.paths, willStash: changes !== '' }
}
