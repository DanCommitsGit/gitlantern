import { showFileVersionAction } from '../../shared/git-actions'
import { shortHashOf } from '../../shared/short-hash'
import { readGitOutput, runGit, type GitRepository } from './run-git'

export interface FileVersion {
    // The short hash of the commit the contents come from.
    shortHash: string
    contents: Buffer
}

/** A file's contents in a commit, or with `fromParent` in the commit's first parent, as for a file it deletes. */
export async function readFileVersion(
    repository: GitRepository,
    commitHash: string,
    path: string,
    fromParent: boolean
): Promise<FileVersion> {
    const result = await runGit({
        ...repository,
        gitArguments: showFileVersionAction(commitHash, path, fromParent).gitArguments
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    const sourceHash = fromParent
        ? (await readGitOutput(repository, ['rev-parse', '--verify', `${commitHash}^`])).trim()
        : commitHash
    return { shortHash: shortHashOf(sourceHash), contents: result.stdout }
}
