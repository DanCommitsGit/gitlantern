import type { Branch, RemoteBranch } from '../../shared/repository-types'
import { runGit, type GitRepository } from './run-git'

const BRANCH_FIELDS = [
    '%(refname)',
    '%(upstream:track,nobracket)',
    '%(committerdate:unix)',
    '%(upstream:short)',
    '%(upstream:remotename)',
    '%(push:remotename)'
]

function trackCount(track: string, word: 'ahead' | 'behind'): number {
    const match = new RegExp(`${word} (\\d+)`).exec(track)
    return match === null ? 0 : Number(match[1])
}

// Reads one line per branch, such as "refs/heads/main\0ahead 2, behind 1\01767225600\0origin/main\0origin\0origin".
// The remote name of a local upstream is ".". A remote that isn't in `remoteNames` counts as none.
export function parseBranches(output: string, remoteNames: readonly string[]): Branch[] {
    const remoteOrNull = (name: string): string | null => (remoteNames.includes(name) ? name : null)
    return output
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => {
            const [refName, track, committedAt, upstream, upstreamRemote, pushRemote] = line.split('\0')
            return {
                name: refName.slice('refs/heads/'.length),
                ahead: trackCount(track, 'ahead'),
                behind: trackCount(track, 'behind'),
                committedAt: Number(committedAt),
                upstream: upstream === '' ? null : upstream,
                pullRemote: remoteOrNull(upstreamRemote),
                pushRemote: remoteOrNull(pushRemote)
            }
        })
}

export async function readBranches(repository: GitRepository): Promise<Branch[]> {
    const [result, remotesResult] = await Promise.all([
        runGit({
            ...repository,
            gitArguments: [
                '--no-optional-locks',
                'for-each-ref',
                `--format=${BRANCH_FIELDS.join('%00')}`,
                'refs/heads/'
            ],
            // The ahead and behind words are translated, and they're matched above.
            environment: { LC_ALL: 'C' }
        }),
        runGit({ ...repository, gitArguments: ['remote'] })
    ])
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    if (remotesResult.exitCode !== 0) throw new Error(remotesResult.stderr.toString().trim())

    return parseBranches(
        result.stdout.toString(),
        remotesResult.stdout
            .toString()
            .split('\n')
            .filter((remote) => remote !== '')
    )
}

export interface Upstream {
    // The full ref, such as "refs/remotes/origin/fix", or "refs/heads/main" for a local upstream.
    ref: string
    // Such as "origin/fix".
    shortName: string
    // Where the upstream lives; null when it's a local branch.
    remote: { name: string; branchName: string } | null
}

// Reads "<ref>\0<short name>\0<remote name>\0<ref on the remote>\0<track>", where the remote name of a local
// upstream is "." and the track of an upstream whose ref is missing is "gone".
export function parseUpstream(output: string): Upstream | null {
    const [ref = '', shortName, remoteName, remoteRef, track] = output.trim().split('\0')
    if (ref === '' || track === 'gone') return null
    const isRemote =
        ref.startsWith('refs/remotes/') && remoteName !== '.' && remoteRef.startsWith('refs/heads/')
    return {
        ref,
        shortName,
        remote: isRemote ? { name: remoteName, branchName: remoteRef.slice('refs/heads/'.length) } : null
    }
}

/** The upstream `branchName` follows; null when it has none or the upstream's ref is missing. */
export async function readUpstream(repository: GitRepository, branchName: string): Promise<Upstream | null> {
    const result = await runGit({
        ...repository,
        gitArguments: [
            '--no-optional-locks',
            'for-each-ref',
            '--format=%(upstream)%00%(upstream:short)%00%(upstream:remotename)%00%(upstream:remoteref)%00%(upstream:track,nobracket)',
            `refs/heads/${branchName}`
        ],
        environment: { LC_ALL: 'C' }
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    return parseUpstream(result.stdout.toString())
}

// Reads one line per remote branch, such as "origin/main\0\01767225600". A symbolic ref such as origin/HEAD has a
// target and is left out.
export function parseRemoteBranches(output: string): RemoteBranch[] {
    return output
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => line.split('\0'))
        .filter(([, symbolicTarget]) => symbolicTarget === '')
        .map(([name, , committedAt]) => ({ name, committedAt: Number(committedAt) }))
}

export async function readRemoteBranches(repository: GitRepository): Promise<RemoteBranch[]> {
    const result = await runGit({
        ...repository,
        gitArguments: [
            '--no-optional-locks',
            'for-each-ref',
            '--format=%(refname:lstrip=2)%00%(symref)%00%(committerdate:unix)',
            'refs/remotes/'
        ]
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    return parseRemoteBranches(result.stdout.toString())
}

export async function isValidBranchName(repository: GitRepository, branchName: string): Promise<boolean> {
    if (branchName === '' || branchName.startsWith('-')) return false
    const result = await runGit({
        ...repository,
        gitArguments: ['check-ref-format', `refs/heads/${branchName}`]
    })
    return result.exitCode === 0
}
