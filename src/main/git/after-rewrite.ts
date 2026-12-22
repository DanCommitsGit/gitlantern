import { rm, writeFile } from 'node:fs/promises'
import { reportGitWarning } from './git-reports'
import { readGitOutput, runGit, type GitCommand, type GitRepository } from './run-git'
import { ACTION_TIMEOUT_MILLISECONDS } from './run-action'

// The commits are rewritten by now, so a failure is only logged.
async function runAndLog(
    repository: GitRepository,
    command: Pick<GitCommand, 'gitArguments' | 'stdin'>
): Promise<void> {
    const result = await runGit({
        ...repository,
        ...command,
        timeoutMilliseconds: ACTION_TIMEOUT_MILLISECONDS
    })
    if (result.exitCode !== 0) {
        reportGitWarning(`git ${command.gitArguments.join(' ')}: ${result.stderr.toString().trim()}`)
    }
}

/** Copies notes to the new commits and runs the post-rewrite hook, as `git rebase` does. */
export async function finishRewrite(
    repository: GitRepository,
    newHashes: Map<string, string>
): Promise<void> {
    const pairs = [...newHashes].map(([oldHash, newHash]) => `${oldHash} ${newHash}\n`).join('')
    try {
        // Copies nothing unless the user set notes.rewriteRef.
        await runAndLog(repository, { gitArguments: ['notes', 'copy', '--for-rewrite=rebase'], stdin: pairs })
        const pairsFile = (
            await readGitOutput(repository, [
                'rev-parse',
                '--path-format=absolute',
                '--git-path',
                'gitlantern-rewritten'
            ])
        ).replace(/\n$/, '')
        await writeFile(pairsFile, pairs)
        await runAndLog(repository, {
            gitArguments: [
                'hook',
                'run',
                '--ignore-missing',
                `--to-stdin=${pairsFile}`,
                'post-rewrite',
                '--',
                'rebase'
            ]
        })
        await rm(pairsFile, { force: true })
    } catch (error) {
        reportGitWarning(`Couldn't finish after rewriting commits: ${String(error)}`)
    }
}
