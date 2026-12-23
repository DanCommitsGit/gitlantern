import type { NamedCommit } from '../../shared/gitlantern-api'
import type { RebasePlace } from '../../shared/rebase-list'
import { readShortCommit } from './read-short-commit'
import { requirePlaceCommit } from './rebase-place'
import type { GitRepository } from './run-git'

/** The commit a branch, tag or hash names now, or null when it names none. A hash can be shortened. */
export async function readNamedCommit(
    repository: GitRepository,
    place: RebasePlace
): Promise<NamedCommit | null> {
    const commitHash = await requirePlaceCommit(repository, place).catch(() => null)
    // A branch or tag named like a hash is looked up before the hash is.
    if (
        commitHash === null ||
        (place.kind === 'commit' && !commitHash.startsWith(place.name.toLowerCase()))
    ) {
        return null
    }
    return { commitHash, ...(await readShortCommit(repository, commitHash)) }
}
