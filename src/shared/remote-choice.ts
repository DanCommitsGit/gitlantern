import type { RepositoryStatus } from './repository-types'

// origin, or else the first remote. `remotes` must not be empty.
export function preferredRemoteOf(remotes: string[]): string {
    return remotes.includes('origin') ? 'origin' : remotes[0]
}

// Where tags are pushed and looked up: the current branch's upstream remote, or else preferredRemoteOf's.
// Null when the repository has no remote.
export function tagRemoteOf(status: RepositoryStatus): string | null {
    if (status.remotes.length === 0) return null
    // A remote's name can hold a slash, so the upstream is matched against each name.
    const upstreamRemote = status.remotes.find((remote) => status.upstream?.startsWith(`${remote}/`))
    return upstreamRemote ?? preferredRemoteOf(status.remotes)
}
