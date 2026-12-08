import type { RemoteUrlRule } from '../../../shared/settings'
import { readRemoteUrl, type ReadRemoteUrl } from './read-remote-url'
import { ruleProblem } from './rule-problem'

/** How `read` shows in the sidebar, with the owner when another remote's repository has the same name. */
export function shortRemoteUrl(read: ReadRemoteUrl, showsOwner: boolean): string {
    const repository =
        showsOwner && read.owner !== null ? `${read.owner}/${read.repository}` : read.repository
    return read.site === null ? repository : `${read.site} · ${repository}`
}

/** Each remote's short URL by remote name, or null for a URL GitLantern can't read. */
export function shortRemoteUrls(
    remotes: readonly { name: string; url: string }[],
    rules: readonly RemoteUrlRule[]
): Map<string, string | null> {
    const workingRules = rules.filter((rule) => ruleProblem(rule) === null)
    const reads = remotes.map((remote) => ({
        name: remote.name,
        read: readRemoteUrl(remote.url, workingRules)
    }))
    const repositoryCounts = new Map<string, number>()
    for (const { read } of reads) {
        if (read === null) continue
        const key = read.repository.toLowerCase()
        repositoryCounts.set(key, (repositoryCounts.get(key) ?? 0) + 1)
    }
    return new Map(
        reads.map(({ name, read }) => [
            name,
            read === null
                ? null
                : shortRemoteUrl(read, (repositoryCounts.get(read.repository.toLowerCase()) ?? 0) > 1)
        ])
    )
}
