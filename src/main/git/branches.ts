import type { Branch, RemoteBranch } from '../../shared/repository-types'
import { runGit, type GitRepository } from './run-git'

const BRANCH_FIELDS = ['%(refname)', '%(upstream:track,nobracket)', '%(committerdate:unix)']

function trackCount(track: string, word: 'ahead' | 'behind'): number {
    const match = new RegExp(`${word} (\\d+)`).exec(track)
    return match === null ? 0 : Number(match[1])
}

// Reads one line per branch, such as "refs/heads/main\0ahead 2, behind 1\01767225600".
export function parseBranches(output: string): Branch[] {
    return output
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => {
            const [refName, track, committedAt] = line.split('\0')
            return {
                name: refName.slice('refs/heads/'.length),
                ahead: trackCount(track, 'ahead'),
                behind: trackCount(track, 'behind'),
                committedAt: Number(committedAt)
            }
        })
}

export async function isValidBranchName(repository: GitRepository, branchName: string): Promise<boolean> {
    if (branchName === '' || branchName.startsWith('-')) return false
    const result = await runGit({
        ...repository,
        gitArguments: ['check-ref-format', `refs/heads/${branchName}`]
    })
    return result.exitCode === 0
}

export async function readBranches(repository: GitRepository): Promise<Branch[]> {
    const result = await runGit({
        ...repository,
        gitArguments: [
            '--no-optional-locks',
            'for-each-ref',
            `--format=${BRANCH_FIELDS.join('%00')}`,
            'refs/heads/'
        ],
        // The ahead and behind words are translated, and they're matched above.
        environment: { LC_ALL: 'C' }
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    return parseBranches(result.stdout.toString())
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
