import type { CommitRef } from '../../shared/history-types'
import { readUpstream } from './branches'
import { runGit, type GitRepository } from './run-git'

export interface ReflogEntry {
    // When the ref moved, in seconds since 1970.
    time: number
    message: string
}

/** Reads the output of `git reflog show --date=unix --format=%gd%x00%gs`, newest first. */
export function parseReflog(output: string): ReflogEntry[] {
    return output
        .split('\n')
        .filter((line) => line.includes('\0'))
        .map((line) => {
            const [selector, message] = line.split('\0')
            const time = Number(selector.slice(selector.lastIndexOf('@{') + 2, -1))
            return { time, message }
        })
}

/** The start point named by the oldest "branch: Created from X" entry of a branch's reflog. */
export function createdFromOf(
    branchReflog: readonly ReflogEntry[]
): { startPoint: string; time: number } | null {
    const prefix = 'branch: Created from '
    const creation = branchReflog.findLast((entry) => entry.message.startsWith(prefix))
    return creation === undefined
        ? null
        : { startPoint: creation.message.slice(prefix.length), time: creation.time }
}

/** The branch HEAD left when it first moved to `branchName` at or after `since`. */
export function checkedOutFromOf(
    headReflog: readonly ReflogEntry[],
    branchName: string,
    since: number
): string | null {
    const prefix = 'checkout: moving from '
    const suffix = ` to ${branchName}`
    const checkout = headReflog.findLast(
        (entry) => entry.time >= since && entry.message.startsWith(prefix) && entry.message.endsWith(suffix)
    )
    return checkout === undefined ? null : checkout.message.slice(prefix.length, -suffix.length)
}

async function readReflog(repository: GitRepository, ref: string): Promise<ReflogEntry[]> {
    const result = await runGit({
        ...repository,
        gitArguments: [
            '--no-optional-locks',
            'reflog',
            'show',
            '--date=unix',
            '--format=%gd%x00%gs',
            ref,
            '--'
        ]
    })
    return result.exitCode === 0 ? parseReflog(result.stdout.toString()) : []
}

async function refExists(repository: GitRepository, ref: string): Promise<boolean> {
    const result = await runGit({
        ...repository,
        gitArguments: ['--no-optional-locks', 'show-ref', '--verify', '--quiet', ref]
    })
    return result.exitCode === 0
}

async function branchRefOf(repository: GitRepository, name: string): Promise<CommitRef | null> {
    if (await refExists(repository, `refs/heads/${name}`)) {
        const upstream = await readUpstream(repository, name)
        return upstream?.remote ? { kind: 'remote', name: upstream.shortName } : { kind: 'branch', name }
    }
    if (await refExists(repository, `refs/remotes/${name}`)) return { kind: 'remote', name }
    return null
}

async function remoteDefaultBranchOf(repository: GitRepository): Promise<CommitRef | null> {
    const remotesResult = await runGit({ ...repository, gitArguments: ['remote'] })
    const remotes = remotesResult.stdout
        .toString()
        .split('\n')
        .filter((remote) => remote !== '')
    const remote = remotes.includes('origin') ? 'origin' : remotes[0]
    if (remote === undefined) return null
    const result = await runGit({
        ...repository,
        gitArguments: ['--no-optional-locks', 'symbolic-ref', '-q', '--short', `refs/remotes/${remote}/HEAD`]
    })
    const target = result.stdout.toString().trim()
    return result.exitCode === 0 && target !== '' ? { kind: 'remote', name: target } : null
}

/**
 * The branch `branchName` was made from, as git's reflogs recorded it, with a local branch replaced by its remote
 * upstream. Falls back to the default branch of origin, or of the first remote when there is no origin.
 */
export async function readBranchBase(
    repository: GitRepository,
    branchName: string
): Promise<CommitRef | null> {
    const createdFrom = createdFromOf(await readReflog(repository, `refs/heads/${branchName}`))
    let startPoint = createdFrom?.startPoint ?? null
    if (createdFrom !== null && startPoint === 'HEAD') {
        startPoint = checkedOutFromOf(await readReflog(repository, 'HEAD'), branchName, createdFrom.time)
    }
    const base =
        startPoint !== null && startPoint !== branchName ? await branchRefOf(repository, startPoint) : null
    return base ?? remoteDefaultBranchOf(repository)
}
