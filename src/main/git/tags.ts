import type { Tag } from '../../shared/repository-types'
import { runGit, type GitRepository } from './run-git'

// %(*objectname) is the commit an annotated tag points to, and empty for a lightweight tag.
const TAG_FIELDS = [
    '%(refname:lstrip=2)',
    '%(objecttype)',
    '%(objectname)',
    '%(*objectname)',
    '%(creatordate:unix)',
    '%(contents:subject)'
]

// Reads one line per tag, such as "v1\0tag\0<tag object>\0<commit>\01767225600\0First release".
export function parseTags(output: string): Omit<Tag, 'isOnRemote'>[] {
    return output
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => {
            const [name, objectType, objectHash, targetHash, createdAt, subject] = line.split('\0')
            const isAnnotated = objectType === 'tag'
            return {
                name,
                commitHash: isAnnotated ? targetHash : objectHash,
                isAnnotated,
                // Dropped for a lightweight tag, where git gives the commit's subject instead.
                subject: isAnnotated ? subject : '',
                createdAt: Number(createdAt)
            }
        })
}

/** Newest first. */
export async function readTags(repository: GitRepository): Promise<Omit<Tag, 'isOnRemote'>[]> {
    const result = await runGit({
        ...repository,
        gitArguments: [
            '--no-optional-locks',
            'for-each-ref',
            '--sort=-creatordate',
            `--format=${TAG_FIELDS.join('%00')}`,
            'refs/tags/'
        ]
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    return parseTags(result.stdout.toString())
}

// Reads lines such as "<hash>\trefs/tags/v1".
export function parseRemoteTagNames(output: string): Set<string> {
    return new Set(
        output
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => line.slice(line.indexOf('\t') + 1).replace(/^refs\/tags\//, ''))
    )
}

/** The names of the tags `remote` has. Rejects when the remote can't be reached. */
export async function readRemoteTagNames(
    repository: GitRepository,
    remote: string,
    environment?: NodeJS.ProcessEnv,
    signal?: AbortSignal
): Promise<Set<string>> {
    const result = await runGit({
        ...repository,
        gitArguments: ['ls-remote', '--tags', '--refs', '--', remote],
        // With no terminal to type into, git fails instead of waiting for a password.
        environment: { GIT_TERMINAL_PROMPT: '0', ...environment },
        signal
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    return parseRemoteTagNames(result.stdout.toString())
}

export async function isValidTagName(repository: GitRepository, tagName: string): Promise<boolean> {
    if (tagName === '' || tagName.startsWith('-')) return false
    const result = await runGit({ ...repository, gitArguments: ['check-ref-format', `refs/tags/${tagName}`] })
    return result.exitCode === 0
}
