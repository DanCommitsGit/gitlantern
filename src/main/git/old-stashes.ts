import type { Commit } from '../../shared/history-types'
import { formatCommand } from '../../shared/git-actions'
import type { OldStashes } from '../../shared/reflog-types'
import { LOG_FIELDS, parseLog } from './commit-log'
import { runGit, type GitRepository } from './run-git'

async function readListed(
    repository: GitRepository,
    hashes: readonly string[],
    format: string
): Promise<string> {
    const result = await runGit({
        ...repository,
        gitArguments: [
            '--no-optional-locks',
            'log',
            '--no-walk=unsorted',
            '--ignore-missing',
            '--no-show-signature',
            '--decorate=full',
            `--format=${format}`,
            '-z',
            '--stdin'
        ],
        // On stdin, because thousands of hashes don't fit on a Windows command line.
        stdin: hashes.map((hash) => `${hash}\n`).join('')
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return result.stdout.toString()
}

// In a stash commit, parent 2 holds the index, and parent 1 is parent 2's only parent.
async function onlyStashCommits(repository: GitRepository, commits: readonly Commit[]): Promise<Commit[]> {
    const shaped = commits.filter(
        ({ parentHashes }) => parentHashes.length === 2 || parentHashes.length === 3
    )
    if (shaped.length === 0) return []
    const fields = (
        await readListed(
            repository,
            [...new Set(shaped.map((commit) => commit.parentHashes[1]))],
            '%H%x00%P%x00%s'
        )
    ).split('\0')
    const indexCommits = new Map<string, { parents: string; subject: string }>()
    for (let start = 0; start + 3 <= fields.length; start += 3) {
        indexCommits.set(fields[start], { parents: fields[start + 1], subject: fields[start + 2] })
    }
    return shaped.filter(({ parentHashes }) => {
        const indexCommit = indexCommits.get(parentHashes[1])
        return indexCommit?.parents === parentHashes[0] && indexCommit.subject.startsWith('index on ')
    })
}

/** The stashes that left the stash list, by a pop or a drop, and whose commits git hasn't deleted yet. Newest first. */
export async function readOldStashes(repository: GitRepository): Promise<OldStashes> {
    const typedArguments = ['fsck', '--unreachable']
    const gitArguments = ['--no-optional-locks', ...typedArguments, '--connectivity-only', '--no-progress']
    const result = await runGit({ ...repository, gitArguments })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    const hashes = result.stdout
        .toString()
        .split('\n')
        .flatMap((line) => /^unreachable commit ([0-9a-f]+)$/.exec(line)?.[1] ?? [])
    const commits =
        hashes.length === 0
            ? []
            : await onlyStashCommits(
                  repository,
                  parseLog(await readListed(repository, hashes, LOG_FIELDS.join('%x00')))
              )
    return {
        stashes: commits.sort((a, b) => Date.parse(b.committerDate) - Date.parse(a.committerDate)),
        record: {
            typedCommand: formatCommand(typedArguments),
            ranCommand: formatCommand(gitArguments),
            exactCommand: formatCommand(result.fullArguments),
            differsFromTyped: true,
            exitCode: 0,
            output: '',
            finishedAt: Date.now()
        }
    }
}
