// What a typed line is checked against.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { readGitFolders } from '../git/git-folders'
import { readGitOutput, runGit, type GitRepository } from '../git/run-git'

export async function readGitCommandNames(repository: GitRepository): Promise<Set<string>> {
    const output = await readGitOutput(repository, ['--list-cmds=builtins,main'])
    return new Set(output.split(/\r?\n/).filter((name) => name !== ''))
}

export async function readIsBisecting(repository: GitRepository): Promise<boolean> {
    const [gitFolder] = await readGitFolders(repository)
    return existsSync(join(gitFolder, 'BISECT_LOG'))
}

export async function readIsColorOff(repository: GitRepository): Promise<boolean> {
    const result = await runGit({ ...repository, gitArguments: ['config', '--get', 'color.ui'] })
    return /^(false|never|no|off|0)$/i.test(result.stdout.toString().trim())
}

/** Whether a plain push can overwrite or delete because of the remote's settings. */
export async function hasPushingSettings(repository: GitRepository): Promise<boolean> {
    const result = await runGit({
        ...repository,
        gitArguments: ['config', '--get-regexp', '^remote\\..*\\.(push|mirror)$']
    })
    return result.exitCode === 0
}
