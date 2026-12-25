import type { PushRemoteSettings } from '../../shared/push-remote'
import type { FileChange, FileStatus, RepositoryStatus } from '../../shared/repository-types'
import { readBisect } from './bisect'
import { readOperation } from './operation'
import { runGit, type GitRepository } from './run-git'

// Number of space-separated fields before the path in each porcelain v2 entry type.
const FIELDS_BEFORE_PATH = { ordinary: 8, renamed: 9, unmerged: 10 }

function pathAfterFields(entry: string, fieldCount: number): string {
    return entry.split(' ').slice(fieldCount).join(' ')
}

export function parseStatus(statusOutput: string): RepositoryStatus {
    const status: RepositoryStatus = {
        branchName: null,
        hasCommits: true,
        headHash: null,
        upstream: null,
        remotes: [],
        branchPushRemote: null,
        allBranchesPushRemote: null,
        unstaged: [],
        staged: [],
        operation: null,
        bisect: null
    }

    function addChange(codes: string, change: Omit<FileChange, 'status'>): void {
        const [stagedCode, unstagedCode] = codes
        if (stagedCode !== '.') status.staged.push({ ...change, status: stagedCode as FileStatus })
        if (unstagedCode !== '.') status.unstaged.push({ ...change, status: unstagedCode as FileStatus })
    }

    const entries = statusOutput.split('\0')
    for (let i = 0; i < entries.length; i++) {
        const entry = entries[i]
        const codes = entry.slice(2, 4)

        if (entry.startsWith('# branch.oid ')) {
            const headHash = entry.slice('# branch.oid '.length)
            status.hasCommits = headHash !== '(initial)'
            status.headHash = status.hasCommits ? headHash : null
        } else if (entry.startsWith('# branch.head ')) {
            const branchName = entry.slice('# branch.head '.length)
            status.branchName = branchName === '(detached)' ? null : branchName
        } else if (entry.startsWith('# branch.upstream ')) {
            status.upstream = entry.slice('# branch.upstream '.length)
        } else if (entry.startsWith('1 ')) {
            addChange(codes, { path: pathAfterFields(entry, FIELDS_BEFORE_PATH.ordinary) })
        } else if (entry.startsWith('2 ')) {
            i++
            addChange(codes, {
                path: pathAfterFields(entry, FIELDS_BEFORE_PATH.renamed),
                originalPath: entries[i]
            })
        } else if (entry.startsWith('u ')) {
            status.unstaged.push({
                path: pathAfterFields(entry, FIELDS_BEFORE_PATH.unmerged),
                status: 'U'
            })
        } else if (entry.startsWith('? ')) {
            status.unstaged.push({ path: entry.slice(2), status: '?' })
        }
    }

    return status
}

// git writes section and variable names in lower case, and keeps the case of a branch name.
const PUSH_REMOTE_KEYS = '^(remote\\.pushdefault|branch\\..*\\.pushremote)$'

// Reads `git config -z --get-regexp` output, such as "branch.main.pushremote\nforgejo\0", for the branch.
export function parsePushRemotes(
    output: string,
    branchName: string | null
): Pick<RepositoryStatus, 'branchPushRemote' | 'allBranchesPushRemote'> {
    const pushRemotes = {
        branchPushRemote: null as string | null,
        allBranchesPushRemote: null as string | null
    }
    for (const entry of output.split('\0')) {
        const lineBreak = entry.indexOf('\n')
        if (lineBreak === -1) continue
        const key = entry.slice(0, lineBreak)
        const value = entry.slice(lineBreak + 1)
        if (key === 'remote.pushdefault') pushRemotes.allBranchesPushRemote = value
        else if (branchName !== null && key === `branch.${branchName}.pushremote`) {
            pushRemotes.branchPushRemote = value
        }
    }
    return pushRemotes
}

interface RemotesAndPushRemoteConfig {
    remotes: string[]
    // The `git config -z --get-regexp` output that parsePushRemotes reads.
    pushRemoteConfig: string
}

async function readRemotesAndPushRemoteConfig(
    repository: GitRepository
): Promise<RemotesAndPushRemoteConfig> {
    const [remotesResult, pushRemotesResult] = await Promise.all([
        runGit({ ...repository, gitArguments: ['remote'] }),
        runGit({ ...repository, gitArguments: ['config', '-z', '--get-regexp', PUSH_REMOTE_KEYS] })
    ])
    if (remotesResult.exitCode !== 0) throw new Error(remotesResult.stderr.toString().trim())
    // git config exits with 1 when nothing matches.
    if (pushRemotesResult.exitCode !== 0 && pushRemotesResult.exitCode !== 1) {
        throw new Error(pushRemotesResult.stderr.toString().trim())
    }
    return {
        remotes: remotesResult.stdout
            .toString()
            .split('\n')
            .filter((remote) => remote !== ''),
        pushRemoteConfig: pushRemotesResult.stdout.toString()
    }
}

/** The push remote settings of `branchName`, which can be any local branch, with the remotes that exist. */
export async function readPushRemoteSettings(
    repository: GitRepository,
    branchName: string
): Promise<PushRemoteSettings> {
    const { remotes, pushRemoteConfig } = await readRemotesAndPushRemoteConfig(repository)
    return { remotes, ...parsePushRemotes(pushRemoteConfig, branchName) }
}

export async function readRepositoryStatus(repository: GitRepository): Promise<RepositoryStatus> {
    const [result, { remotes, pushRemoteConfig }] = await Promise.all([
        runGit({
            ...repository,
            gitArguments: [
                '--no-optional-locks',
                'status',
                '--porcelain=v2',
                '--branch',
                '--untracked-files=all',
                '-z'
            ]
        }),
        readRemotesAndPushRemoteConfig(repository)
    ])
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    const status = parseStatus(result.stdout.toString())
    const [operation, bisect] = await Promise.all([
        readOperation(
            repository,
            status.branchName,
            status.unstaged.some((change) => change.status === 'U')
        ),
        readBisect(repository)
    ])
    return {
        ...status,
        ...parsePushRemotes(pushRemoteConfig, status.branchName),
        operation,
        bisect,
        remotes
    }
}
