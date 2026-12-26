import { rm, writeFile } from 'node:fs/promises'
import { reportGitWarning } from './git-reports'
import { isGitVersionAtLeast } from './git-version'
import { readGitOutput, runGit, type GitCommand, type GitRepository } from './run-git'
import { ACTION_TIMEOUT_MILLISECONDS } from './run-action'

// Runs the post-rewrite hook from the top folder, with the file in $1 as its input.
const HOOK_ALIAS =
    'alias.gitlantern-post-rewrite=!f() { hook=$(git rev-parse --git-path hooks/post-rewrite); ' +
    'if test -x "$hook"; then "$hook" rebase < "$1" >&2; fi; }; f'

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

async function postRewriteHookArguments(repository: GitRepository, pairsFile: string): Promise<string[]> {
    // `git hook run` has `--to-stdin` from git 2.40.
    if (isGitVersionAtLeast(await readGitOutput(repository, ['version']), 2, 40)) {
        return ['hook', 'run', '--ignore-missing', `--to-stdin=${pairsFile}`, 'post-rewrite', '--', 'rebase']
    }
    return ['-c', HOOK_ALIAS, 'gitlantern-post-rewrite', pairsFile]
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
            gitArguments: await postRewriteHookArguments(repository, pairsFile)
        })
        await rm(pairsFile, { force: true })
    } catch (error) {
        reportGitWarning(`Couldn't finish after rewriting commits: ${String(error)}`)
    }
}
