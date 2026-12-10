import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { splitCommitMessage, type CommitMessage } from '../../shared/commit-message'
import { runGit, type GitRepository } from './run-git'

/**
 * The message in the file that `commit.template` names, with `#` comment lines removed, as git shows it in the editor.
 * null when the setting is missing or names a file that can't be read.
 */
// shortcut: assumes core.commentChar is "#", read `git config core.commentChar` if someone changes it.
export async function readCommitTemplate(repository: GitRepository): Promise<CommitMessage | null> {
    const result = await runGit({ ...repository, gitArguments: ['config', '--path', 'commit.template'] })
    const templatePath = result.stdout.toString().trim()
    if (result.exitCode !== 0 || templatePath === '') return null
    try {
        const text = await readFile(resolve(repository.repositoryPath, templatePath), 'utf8')
        return splitCommitMessage(
            text
                .split(/\r?\n/)
                .filter((line) => !line.startsWith('#'))
                .join('\n')
        )
    } catch {
        return null
    }
}
