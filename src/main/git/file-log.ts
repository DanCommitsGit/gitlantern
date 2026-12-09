import { fileLogAction } from '../../shared/git-actions'
import type { Commit, FileLog } from '../../shared/history-types'
import { parseNameStatus } from './commit-files'
import { commitOfFields, LOG_FIELDS } from './commit-log'
import { readRecordOf } from './read-record'
import { runGit, type GitRepository } from './run-git'

// Marks where each commit's record begins, so the status lines after one commit's fields aren't taken for the next commit.
const COMMIT_START = '\x01'

// Each commit's fields are followed by the file's status line, which a merge commit doesn't have.
export function parseFileLog(logOutput: string): Commit[] {
    return logOutput
        .split(COMMIT_START)
        .slice(1)
        .map((record) => {
            const fields = record.split('\0')
            const commit = commitOfFields(fields.slice(0, LOG_FIELDS.length))
            const [file] = parseNameStatus(fields.slice(LOG_FIELDS.length).join('\0'))
            return file === undefined ? commit : { ...commit, file }
        })
}

async function isOnCurrentBranch(repository: GitRepository, commitHash: string): Promise<boolean> {
    const result = await runGit({
        ...repository,
        gitArguments: ['merge-base', '--is-ancestor', '--end-of-options', commitHash, 'HEAD']
    })
    return result.exitCode === 0
}

/**
 * The commits that changed the file at `path`, newest first, following renames. They are the current branch's, unless
 * `fromCommit` isn't on it, when they are the commits from `fromCommit` back.
 */
export async function readFileLog(
    repository: GitRepository,
    path: string,
    fromCommit: string | null
): Promise<FileLog> {
    const startHash =
        fromCommit !== null && !(await isOnCurrentBranch(repository, fromCommit)) ? fromCommit : null
    const action = fileLogAction(path, startHash)
    const [literalPaths, log, ...rest] = action.gitArguments
    // shortcut: reads the whole history at once, because `--skip` counts commits before `--follow` filters them, so
    // pages would skip the wrong commits. Page by hash if a file's history gets too long to read at once.
    const gitArguments = [
        literalPaths,
        '--no-optional-locks',
        log,
        '--no-show-signature',
        `--format=${COMMIT_START}${LOG_FIELDS.join('%x00')}`,
        '--name-status',
        '-z',
        ...rest
    ]
    const result = await runGit({ ...repository, gitArguments })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    return {
        commits: parseFileLog(result.stdout.toString()),
        startHash,
        record: readRecordOf({ ...action, gitArguments }, result)
    }
}
