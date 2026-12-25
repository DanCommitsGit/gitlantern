// The repositories a typed line works in through git's own options.
import { basename, dirname, normalize } from 'node:path'
import { runGit, type GitRepository } from '../git/run-git'
import type { LineGitCommand } from './typed-line'

export interface TargetRepository {
    gitFolder: string
    commonFolder: string
    // The top folder, or the git folder where there is no working tree.
    path: string
    // Runs git in this repository.
    git: GitRepository
}

const TAKES_A_VALUE = ['-C', '--git-dir', '--work-tree', '-c']

// The options that decide which repository git works in.
function locationOptions(options: string[]): string[] {
    const kept: string[] = []
    for (let index = 0; index < options.length; index++) {
        const option = options[index]
        const length = TAKES_A_VALUE.includes(option) ? 2 : 1
        const isLocation =
            option === '-C' ||
            option === '--bare' ||
            /^--(git-dir|work-tree)($|=)/.test(option) ||
            (option === '-c' && /^safe\.bareRepository=/i.test(options[index + 1] ?? ''))
        if (isLocation) kept.push(...options.slice(index, index + length))
        index += length - 1
    }
    return kept
}

async function readPath(repository: GitRepository, gitArguments: string[]): Promise<string | null> {
    const result = await runGit({ ...repository, gitArguments })
    const path = result.stdout.toString().trim()
    return result.exitCode === 0 && path !== '' ? normalize(path) : null
}

async function readTarget(repository: GitRepository, options: string[]): Promise<TargetRepository | null> {
    const read = (...gitArguments: string[]): Promise<string | null> =>
        readPath(repository, [...options, 'rev-parse', ...gitArguments])
    const gitFolder = await read('--absolute-git-dir')
    if (gitFolder === null) return null
    const commonFolder = (await read('--path-format=absolute', '--git-common-dir')) ?? gitFolder
    const top = await read('--show-toplevel')
    // --git-dir can leave the current folder as the working tree, which names a different repository.
    const isTopOfRepository =
        top !== null &&
        (await readPath({ ...repository, repositoryPath: top }, ['rev-parse', '--absolute-git-dir'])) ===
            gitFolder
    const ownFolder = basename(gitFolder) === '.git' ? dirname(gitFolder) : gitFolder
    const path = isTopOfRepository ? top : ownFolder
    return {
        gitFolder,
        commonFolder,
        path,
        git: {
            ...repository,
            repositoryPath: path,
            gitEnvironment: { ...repository.gitEnvironment, GIT_DIR: gitFolder }
        }
    }
}

/**
 * The repositories the commands work in, the open one first. A command whose options the shell fills in, or that
 * point at a folder without a repository, adds none.
 */
export async function findTargetRepositories(
    repository: GitRepository,
    commands: LineGitCommand[]
): Promise<TargetRepository[]> {
    const optionSets = new Map<string, string[]>([['[]', []]])
    for (const command of commands) {
        if (command.isShellAlias || command.hasUnknownOption) continue
        const options = locationOptions(command.options)
        optionSets.set(JSON.stringify(options), options)
    }
    const targets = await Promise.all(
        [...optionSets.values()].map((options) => readTarget(repository, options))
    )
    return targets.filter((target) => target !== null)
}
