import { ACTION_TIMEOUT_MILLISECONDS } from './run-action'
import { decodeCommitText } from './raw-commit'
import { readGitOutput, runGit, type GitCommand, type GitRepository } from './run-git'

/** What a path holds in a tree, with `mode` and `hash` as `git ls-tree` prints them; null when the path is gone. */
export type TreeEntry = { mode: string; hash: string } | null

/** A commit to make. */
export interface NewCommit {
    tree: string
    // Paths that differ from `tree`, each as the latin1 reading of the path's bytes. Signed commits can't have any.
    changes?: ReadonlyMap<string, TreeEntry>
    // A hash, or the index of an earlier commit in the same list.
    parents: (string | number)[]
    // "Name <email> seconds zone", in `encoding`.
    author: Buffer
    // null for UTF-8.
    encoding: string | null
    message: Buffer
}

// Exists only while fast-import runs.
const TEMPORARY_REF = 'refs/gitlantern/rewrite'

async function runWriting(
    repository: GitRepository,
    command: Pick<GitCommand, 'gitArguments' | 'stdin' | 'environment'>
): Promise<string> {
    const result = await runGit({
        ...repository,
        ...command,
        timeoutMilliseconds: ACTION_TIMEOUT_MILLISECONDS
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return result.stdout.toString()
}

// fast-import reads a quoted path the way C would.
function quotePath(path: string): string {
    return `"${path.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n')}"`
}

// Removals come first, so a file can take the place of a folder.
function changeLines(changes: ReadonlyMap<string, TreeEntry>): Buffer {
    const entries = [...changes]
    const removals = entries.filter(([, entry]) => entry === null).map(([path]) => `D ${quotePath(path)}\n`)
    const additions = entries.flatMap(([path, entry]) =>
        entry === null ? [] : [`M ${entry.mode} ${entry.hash} ${quotePath(path)}\n`]
    )
    return Buffer.from([...removals, ...additions].join(''), 'latin1')
}

/** Makes the commits with `git fast-import`, unsigned, with `committer` as their committer line. */
export async function importCommits(
    repository: GitRepository,
    commits: NewCommit[],
    committer: string,
    hashLength: number
): Promise<string[]> {
    const chunks: (string | Buffer)[] = []
    commits.forEach((commit, index) => {
        const mark = `:${index + 1}`
        // Without "from", fast-import continues from the ref's tip unless the ref was just reset.
        if (commit.parents.length === 0) chunks.push(`reset ${TEMPORARY_REF}\n`)
        chunks.push(`commit ${TEMPORARY_REF}\nmark ${mark}\nauthor `, commit.author)
        chunks.push(`\ncommitter ${committer}\n`)
        if (commit.encoding !== null) chunks.push(`encoding ${commit.encoding}\n`)
        chunks.push(`data ${commit.message.length}\n`, commit.message, '\n')
        commit.parents.forEach((parent, parentIndex) => {
            const command = parentIndex === 0 ? 'from' : 'merge'
            chunks.push(`${command} ${typeof parent === 'number' ? `:${parent + 1}` : parent}\n`)
        })
        // Sets the whole tree. fast-import ignores an empty tree here, so the parent's files are deleted first.
        chunks.push(`deleteall\nM 040000 ${commit.tree} \n`)
        if (commit.changes !== undefined) chunks.push(changeLines(commit.changes))
        chunks.push(`\nget-mark ${mark}\n`)
    })
    chunks.push(`reset ${TEMPORARY_REF}\nfrom ${'0'.repeat(hashLength)}\n\ndone\n`)

    const output = await runWriting(repository, {
        gitArguments: ['fast-import', '--quiet', '--done', '--date-format=raw-permissive'],
        stdin: Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)))
    })
    return output.split('\n').filter((line) => line !== '')
}

// fast-import can't sign, so signed commits are made one at a time.
async function commitSignedTrees(repository: GitRepository, commits: NewCommit[]): Promise<string[]> {
    const hashes: string[] = []
    for (const commit of commits) {
        const author = decodeCommitText(commit.author, commit.encoding)
        const [, name, email, seconds, zone] = /^(.*?) ?<(.*)> (\S+) (\S+)$/.exec(author) ?? []
        if (seconds === undefined) throw new Error(`A commit's author can't be read: ${author}`)
        const parentArguments = commit.parents.flatMap((parent) => [
            '-p',
            typeof parent === 'number' ? hashes[parent] : parent
        ])
        const output = await runWriting(repository, {
            gitArguments: [
                '-c',
                'i18n.commitEncoding=UTF-8',
                'commit-tree',
                '-S',
                commit.tree,
                ...parentArguments,
                '-F',
                '-'
            ],
            stdin: decodeCommitText(commit.message, commit.encoding),
            environment: {
                GIT_AUTHOR_NAME: name,
                GIT_AUTHOR_EMAIL: email,
                GIT_AUTHOR_DATE: `@${seconds} ${zone}`
            }
        })
        hashes.push(output.trim())
    }
    return hashes
}

/** Makes the commits, committed now by the current committer and signed if git is set to sign. Moves no ref. */
export async function writeCommits(
    repository: GitRepository,
    commits: NewCommit[],
    hashLength: number
): Promise<string[]> {
    const signing = await runGit({
        ...repository,
        gitArguments: ['config', '--type=bool', '--get', 'commit.gpgSign']
    })
    if (signing.stdout.toString().trim() === 'true') return commitSignedTrees(repository, commits)
    // shortcut: a non-ASCII committer name is written as UTF-8 even on a commit that names another encoding.
    const committer = (await readGitOutput(repository, ['var', 'GIT_COMMITTER_IDENT'])).trim()
    return importCommits(repository, commits, committer, hashLength)
}
