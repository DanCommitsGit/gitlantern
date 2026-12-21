import type { RepositoryStatus, Tag, TagList } from './repository-types'

// origin, or else the first remote. `remotes` must not be empty.
export function preferredRemoteOf(remotes: string[]): string {
    return remotes.includes('origin') ? 'origin' : remotes[0]
}

// The remote the current branch's upstream is on. Null when the branch has no upstream on a listed remote.
export function upstreamRemoteOf(status: RepositoryStatus): string | null {
    // A remote's name can hold a slash, so the upstream is matched against each name.
    return status.remotes.find((remote) => status.upstream?.startsWith(`${remote}/`)) ?? null
}

// Where tags are pushed and looked up: the current branch's upstream remote, or else preferredRemoteOf's.
// Null when the repository has no remote.
export function tagRemoteOf(status: RepositoryStatus): string | null {
    if (status.remotes.length === 0) return null
    return upstreamRemoteOf(status) ?? preferredRemoteOf(status.remotes)
}

// Marks each tag as on the tag remote (true), not on it (false), or unknown (null) when no remote tags were read or
// they came from a different remote than the one tagRemoteOf picks now.
export function tagsWithRemoteState(tagList: TagList, status: RepositoryStatus): Tag[] {
    const { remoteTags } = tagList
    const knownNames = remoteTags?.remote === tagRemoteOf(status) ? new Set(remoteTags.names) : null
    return tagList.tags.map((tag) => ({
        ...tag,
        isOnRemote: knownNames === null ? null : knownNames.has(tag.name)
    }))
}
