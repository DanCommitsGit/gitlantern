import { readFile, writeFile } from 'node:fs/promises'
import type { CommandRecord } from '../../shared/command-record'
import { runAction } from './run-action'
import { readGitOutput, runGit, type GitRepository } from './run-git'

// Tidies a message as `git commit -m` does, keeping lines that start with "#". Throws when nothing is left.
async function cleanMessage(repository: GitRepository, message: string): Promise<string> {
    const result = await runGit({ ...repository, gitArguments: ['stripspace'], stdin: message })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    const cleaned = result.stdout.toString()
    if (cleaned === '') throw new Error('The commit message is empty')
    return cleaned
}

/**
 * The message to commit with, after the commit-msg hook has had its say, or the hook's record when the hook refuses.
 * `typedArguments` are the command the record shows as typed.
 */
export async function checkCommitMessage(
    repository: GitRepository,
    message: string,
    typedArguments: string[]
): Promise<{ message: string } | { refusal: CommandRecord }> {
    const messageFile = (
        await readGitOutput(repository, [
            'rev-parse',
            '--path-format=absolute',
            '--git-path',
            'COMMIT_EDITMSG'
        ])
    ).replace(/\n$/, '')
    await writeFile(messageFile, await cleanMessage(repository, message))
    const record = await runAction(repository, {
        typedArguments,
        gitArguments: ['hook', 'run', '--ignore-missing', 'commit-msg', '--', messageFile],
        differsFromTyped: true
    })
    if (record.exitCode !== 0) return { refusal: record }
    return { message: await cleanMessage(repository, await readFile(messageFile, 'utf8')) }
}
