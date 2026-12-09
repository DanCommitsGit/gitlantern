import { blameAction } from '../../shared/git-actions'
import type { BlameCommit, BlameLine, FileBlame } from '../../shared/history-types'
import { readRecordOf } from './read-record'
import { runGit, type GitRepository } from './run-git'

// Git's name for lines that aren't committed yet.
const UNCOMMITTED_HASH = /^0+$/

// The first line of each group of lines in `--porcelain` output: the commit, then line numbers.
const GROUP_HEADER = /^([0-9a-f]{40,64}) \d+ \d+/

interface ParsedBlame {
    lines: BlameLine[]
    commits: Record<string, BlameCommit>
}

// Git describes each commit once, with the first line it blames. Each file line starts with a tab. Lines end without
// their carriage return.
export function parseBlame(porcelainOutput: string): ParsedBlame {
    const lines: BlameLine[] = []
    const commits: Record<string, BlameCommit> = {}
    let commitHash: string | null = null
    let described: Partial<BlameCommit> & { authorSeconds?: number } = {}

    for (const outputLine of porcelainOutput.split('\n')) {
        if (outputLine.startsWith('\t')) {
            if (commitHash !== null && commits[commitHash] === undefined) {
                commits[commitHash] = {
                    hash: commitHash,
                    summary: described.summary ?? '',
                    authorName: described.authorName ?? '',
                    authorEmail: described.authorEmail ?? '',
                    authorDate: new Date((described.authorSeconds ?? 0) * 1000).toISOString()
                }
            }
            lines.push({ commitHash, text: outputLine.slice(1).replace(/\r$/, '') })
            continue
        }
        const header = GROUP_HEADER.exec(outputLine)
        if (header !== null) {
            commitHash = UNCOMMITTED_HASH.test(header[1]) ? null : header[1]
            described = {}
            continue
        }
        const space = outputLine.indexOf(' ')
        const key = space === -1 ? outputLine : outputLine.slice(0, space)
        const value = space === -1 ? '' : outputLine.slice(space + 1)
        if (key === 'summary') described.summary = value
        else if (key === 'author') described.authorName = value
        else if (key === 'author-mail') described.authorEmail = value.replace(/^<|>$/g, '')
        else if (key === 'author-time') described.authorSeconds = Number(value)
    }
    return { lines, commits }
}

/**
 * Which commit last changed each line of the file at `path`: the file on disk when `commitHash` is null, otherwise its
 * version in that commit, or with `fromParent` in the commit's first parent.
 */
export async function readFileBlame(
    repository: GitRepository,
    path: string,
    commitHash: string | null,
    fromParent: boolean
): Promise<FileBlame> {
    const action = blameAction(path, commitHash, fromParent)
    const gitArguments = ['--no-optional-locks', ...action.gitArguments]
    const result = await runGit({ ...repository, gitArguments })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    const record = readRecordOf({ ...action, gitArguments }, result)
    const { lines, commits } = parseBlame(result.stdout.toString())
    // Git's own test for a binary file: a zero byte.
    if (lines.some((line) => line.text.includes('\0'))) return { kind: 'binary', record }
    return { kind: 'text', lines, commits, record }
}
