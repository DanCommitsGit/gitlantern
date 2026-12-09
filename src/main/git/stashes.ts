import type { Stash } from '../../shared/repository-types'
import { stashNameOf } from '../../shared/git-actions'
import { runGit, type GitRepository } from './run-git'

const STASH_FIELDS = ['%H', '%gd', '%gs', '%an', '%ae', '%aI']

// Reads "On main: Fix login" (a stash made with a message) and "WIP on main: 1a2b3c4 Add search" (one without).
const STASH_SUBJECT = /^(WIP on|On) ([^:]+): (.*)$/

export function parseStashSubject(subject: string): Pick<Stash, 'message' | 'branchName'> {
    const parts = STASH_SUBJECT.exec(subject)
    if (parts === null) return { message: subject, branchName: null }
    const [, prefix, branchName, rest] = parts
    return {
        message: prefix === 'WIP on' ? `WIP ${rest}` : rest,
        branchName: branchName === '(no branch)' ? null : branchName
    }
}

// One NUL-ended record per stash, with fields separated by \x1f, such as "<hash>\x1fstash@{0}\x1fOn main: Fix".
export function parseStashes(output: string): Stash[] {
    return output
        .split('\0')
        .filter((record) => record !== '')
        .map((record) => {
            const [hash, name, subject, authorName, authorEmail, authorDate] = record.split('\x1f')
            return {
                hash,
                index: Number(/\{(\d+)\}/.exec(name)?.[1]),
                ...parseStashSubject(subject),
                authorName,
                authorEmail,
                authorDate
            }
        })
}

/** The commit of the stash at `index` in the list, or an empty string when the list is shorter. */
export async function readStashHashAt(repository: GitRepository, index: number): Promise<string> {
    const result = await runGit({
        ...repository,
        gitArguments: ['--no-optional-locks', 'rev-parse', '--quiet', '--verify', stashNameOf(index)]
    })
    return result.stdout.toString().trim()
}

/** Newest first, as `git stash list` prints them. */
export async function readStashes(repository: GitRepository): Promise<Stash[]> {
    const result = await runGit({
        ...repository,
        gitArguments: ['--no-optional-locks', 'stash', 'list', '-z', `--format=${STASH_FIELDS.join('%x1f')}`]
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    return parseStashes(result.stdout.toString())
}

/** The untracked files a stash saved, which `git stash push --include-untracked` keeps in the stash's third parent. */
export async function readStashUntrackedPaths(
    repository: GitRepository,
    stashHash: string
): Promise<string[]> {
    const result = await runGit({
        ...repository,
        gitArguments: ['ls-tree', '-r', '-z', '--name-only', '--end-of-options', `${stashHash}^3`]
    })
    if (result.exitCode !== 0) return []
    return result.stdout
        .toString()
        .split('\0')
        .filter((path) => path !== '')
}
