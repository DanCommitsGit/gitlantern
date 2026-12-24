import type { CommandRecord } from '../../shared/command-record'
import type { Stash } from '../../shared/repository-types'
import { stashNameOf } from '../../shared/git-actions'
import { parseStashSubject } from '../../shared/stash-subject'
import { runGit, type GitRepository } from './run-git'

const STASH_FIELDS = ['%H', '%gd', '%gs', '%an', '%ae', '%aI']

// One NUL-ended record per stash, with fields separated by \x1f, such as "<hash>\x1fstash@{0}\x1fOn main: Fix".
export function parseStashes(output: string): Omit<Stash, 'gitRestages'>[] {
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

/** The newest stash's commit, or an empty string when there are no stashes. */
export async function readStashTip(repository: GitRepository): Promise<string> {
    const result = await runGit({
        ...repository,
        gitArguments: ['rev-parse', '--quiet', '--verify', 'refs/stash']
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

    const stashes = parseStashes(result.stdout.toString())
    if (stashes.length === 0) return []
    const gitRestages = await readStashIndexSetting(repository)
    return stashes.map((stash) => ({ ...stash, gitRestages }))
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

/** Whether git's stash.index setting asks Pop and Apply to stage again what was staged. */
export async function readStashIndexSetting(repository: GitRepository): Promise<boolean> {
    const result = await runGit({
        ...repository,
        gitArguments: ['config', '--type=bool', '--get', 'stash.index']
    })
    return result.stdout.toString().trim() === 'true'
}

const RESTAGE_HELP =
    'To try without restaging, turn off "Pop and Apply restage what was staged" in Settings, and git\'s stash.index if set.'

/** Adds advice to the output when git refuses a Pop or Apply because restaging conflicts. */
export function withRestageHelp(record: CommandRecord): CommandRecord {
    if (record.exitCode === 0 || !record.output.includes('conflicts in index')) return record
    return { ...record, output: `${record.output}\n${RESTAGE_HELP}` }
}
