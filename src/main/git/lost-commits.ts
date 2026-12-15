import { readGitOutput, runGit, type GitRepository } from './run-git'

const EVERY_REF_BUT_STASH = ['--exclude=refs/stash', '--all']

const SECONDS_PER_DAY = 86_400

// An amend, rebase or cherry-pick gives the new commit the old one's author and author date.
function authoredKeyOf(authorEmail: string, authorTime: string): string {
    return `${authorEmail}\0${authorTime}`
}

interface UnreachableCommit {
    hash: string
    authorEmail: string
    authorTime: string
}

async function readUnreachable(
    repository: GitRepository,
    hashes: readonly string[]
): Promise<UnreachableCommit[]> {
    const result = await runGit({
        ...repository,
        gitArguments: [
            '--no-optional-locks',
            'log',
            '--no-show-signature',
            '--ignore-missing',
            '--format=%H%x00%ae%x00%at',
            '--stdin',
            '--not',
            ...EVERY_REF_BUT_STASH
        ],
        // On stdin, because thousands of hashes don't fit on a Windows command line.
        stdin: hashes.map((hash) => `${hash}\n`).join('')
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return result.stdout
        .toString()
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => {
            const [hash, authorEmail, authorTime] = line.split('\0')
            return { hash, authorEmail, authorTime }
        })
}

/**
 * The hashes among `hashes` whose commit no branch, tag or HEAD has, leaving out commits that such a ref has a copy of,
 * as after an amend or a rebase.
 */
export async function readLostCommits(
    repository: GitRepository,
    hashes: readonly string[]
): Promise<Set<string>> {
    if (hashes.length === 0) return new Set()
    const asked = new Set(hashes)
    const unreachable = (await readUnreachable(repository, [...asked])).filter(({ hash }) => asked.has(hash))
    if (unreachable.length === 0) return new Set()

    // A copy is committed after the original was authored, so older history doesn't need reading.
    const oldestAuthorTime = unreachable.reduce(
        (oldest, { authorTime }) => Math.min(oldest, Number(authorTime)),
        Infinity
    )
    const since = new Date(Math.max(0, oldestAuthorTime - SECONDS_PER_DAY) * 1000).toISOString()
    const reachable = await readGitOutput(repository, [
        '--no-optional-locks',
        'log',
        '--no-show-signature',
        '--format=%ae%x00%at',
        `--since=${since}`,
        ...EVERY_REF_BUT_STASH
    ])
    const reachableKeys = new Set(reachable.split('\n'))
    return new Set(
        unreachable
            .filter(
                ({ authorEmail, authorTime }) => !reachableKeys.has(authoredKeyOf(authorEmail, authorTime))
            )
            .map(({ hash }) => hash)
    )
}
