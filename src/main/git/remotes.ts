import type { Remote, RemoteBranch } from '../../shared/repository-types'
import { readRemoteBranches } from './branches'
import { runGit, type GitRepository } from './run-git'
import { withSshHostName } from './ssh-host'

interface RemoteConfig {
    remotes: { name: string; url: string }[]
    // Each local branch's remote, from branch.<name>.remote.
    branchRemotes: { branchName: string; remote: string }[]
    // From url.<base>.insteadOf: git uses `base` in place of a URL's leading `prefix`.
    urlRewrites: { prefix: string; base: string }[]
}

// Reads `git config -z --get-regexp` output, such as "remote.origin.url\nhttps://example.com/repo.git\0". A remote with
// more than one URL fetches from the first.
export function parseRemoteConfig(output: string): RemoteConfig {
    const config: RemoteConfig = { remotes: [], branchRemotes: [], urlRewrites: [] }
    for (const entry of output.split('\0')) {
        const lineBreak = entry.indexOf('\n')
        if (lineBreak === -1) continue
        const key = entry.slice(0, lineBreak)
        const value = entry.slice(lineBreak + 1)
        // Remote and branch names can hold dots, so only the first and last parts of the key are fixed.
        const remoteName = /^remote\.(.+)\.url$/s.exec(key)?.[1]
        const branchName = /^branch\.(.+)\.remote$/s.exec(key)?.[1]
        const base = /^url\.(.+)\.insteadof$/s.exec(key)?.[1]
        if (base !== undefined) config.urlRewrites.push({ prefix: value, base })
        if (remoteName !== undefined && !config.remotes.some((remote) => remote.name === remoteName)) {
            config.remotes.push({ name: remoteName, url: value })
        } else if (branchName !== undefined) {
            config.branchRemotes.push({ branchName, remote: value })
        }
    }
    return config
}

// A remote's name can hold a slash, so a branch belongs to the longest remote name it starts with.
export function remoteOfBranch(branchName: string, remoteNames: string[]): string | undefined {
    return remoteNames
        .filter((remoteName) => branchName.startsWith(`${remoteName}/`))
        .sort((first, second) => second.length - first.length)[0]
}

// Git applies the rewrite with the longest matching prefix.
function rewriteUrl(url: string, rewrites: RemoteConfig['urlRewrites']): string {
    const rewrite = rewrites
        .filter(({ prefix }) => prefix !== '' && url.startsWith(prefix))
        .sort((first, second) => second.prefix.length - first.prefix.length)[0]
    return rewrite === undefined ? url : rewrite.base + url.slice(rewrite.prefix.length)
}

export function groupRemotes(config: RemoteConfig, remoteBranches: RemoteBranch[]): Remote[] {
    const remoteNames = config.remotes.map((remote) => remote.name)
    return config.remotes.map(({ name, url }) => ({
        name,
        url,
        connectionUrl: rewriteUrl(url, config.urlRewrites),
        branches: remoteBranches
            .filter((branch) => remoteOfBranch(branch.name, remoteNames) === name)
            .sort((first, second) => first.name.localeCompare(second.name)),
        trackingBranchNames: config.branchRemotes
            .filter((branchRemote) => branchRemote.remote === name)
            .map((branchRemote) => branchRemote.branchName)
    }))
}

/** The remotes in the order they're configured. */
export async function readRemotes(repository: GitRepository): Promise<Remote[]> {
    const [result, remoteBranches] = await Promise.all([
        runGit({
            ...repository,
            gitArguments: [
                'config',
                '-z',
                '--get-regexp',
                '^(remote\\..*\\.url|branch\\..*\\.remote|url\\..*\\.insteadof)$'
            ]
        }),
        readRemoteBranches(repository)
    ])
    // git config exits with 1 when nothing matches.
    if (result.exitCode !== 0 && result.exitCode !== 1) throw new Error(result.stderr.toString().trim())
    const remotes = groupRemotes(parseRemoteConfig(result.stdout.toString()), remoteBranches)
    return Promise.all(
        remotes.map(async (remote) => ({
            ...remote,
            connectionUrl: await withSshHostName(remote.connectionUrl)
        }))
    )
}

export async function isValidRemoteName(repository: GitRepository, remoteName: string): Promise<boolean> {
    if (remoteName === '' || remoteName.startsWith('-')) return false
    // The check git remote add makes.
    const result = await runGit({
        ...repository,
        gitArguments: ['check-ref-format', `refs/remotes/${remoteName}/test`]
    })
    return result.exitCode === 0
}
