import { decodeCommitText, readRawCommits, type RawCommit } from './raw-commit'
import { readGitOutput, type GitRepository } from './run-git'
import { writeCommits, type NewCommit } from './write-commits'

/** What takes a commit's place when it is rewritten. */
export interface CommitReplacement {
    parentHashes: string[]
    // The commit whose author and author date the new commit gets.
    authorCommit: RawCommit
    message: string
}

/**
 * The commit and every later commit up to `headHash` that has it in its history, parents before children, so the
 * commit comes first.
 */
export async function readCommitsToRebuild(
    repository: GitRepository,
    commitHash: string,
    headHash: string
): Promise<RawCommit[]> {
    const later = await readGitOutput(repository, [
        'rev-list',
        '--reverse',
        '--topo-order',
        '--ancestry-path',
        '--end-of-options',
        `${commitHash}..${headHash}`
    ])
    // shortcut: runGit caps output at 64 MB, roughly 100,000 commits. Read in batches if a repository needs more.
    return readRawCommits(repository, [commitHash, ...later.split('\n').filter((hash) => hash !== '')])
}

/**
 * Makes `commits` again, as `readCommitsToRebuild` lists them, with the first one replaced. Every commit keeps its
 * files, so nothing can conflict, and no ref, file or the index changes. Returns each old hash with its new one.
 */
export async function rewriteCommits(
    repository: GitRepository,
    commits: RawCommit[],
    replacement: CommitReplacement
): Promise<Map<string, string>> {
    const indexOfHash = new Map(commits.map((commit, index) => [commit.hash, index]))
    const parentsOf = (parentHashes: string[]): (string | number)[] =>
        parentHashes.map((parentHash) => indexOfHash.get(parentHash) ?? parentHash)

    const newCommits = commits.map((commit, index): NewCommit => {
        if (index > 0) return { ...commit, parents: parentsOf(commit.parentHashes) }
        const { authorCommit } = replacement
        return {
            tree: commit.tree,
            parents: parentsOf(replacement.parentHashes),
            // The new message is UTF-8, so an author stored in another encoding has to be converted.
            author:
                authorCommit.encoding === null
                    ? authorCommit.author
                    : Buffer.from(decodeCommitText(authorCommit.author, authorCommit.encoding)),
            encoding: null,
            message: Buffer.from(replacement.message)
        }
    })

    const newHashes = await writeCommits(repository, newCommits, commits[0].hash.length)
    return new Map(commits.map((commit, index) => [commit.hash, newHashes[index]]))
}
