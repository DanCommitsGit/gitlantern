import { existsSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import type { ConfigFileScope } from '../../shared/git-config'
import type { ConfigListEntry } from './config-list'
import { isInIncludedGit, systemSettingsFile } from './included-git'
import { runGit, type Git } from './run-git'

/** The path with forward slashes, which is how git prints paths on every system. */
export function withForwardSlashes(path: string): string {
    return path.replaceAll('\\', '/')
}

/**
 * A path as git prints it, made absolute with forward slashes. Git gives the repository's config files relative to the
 * top of the working tree.
 */
export function absoluteConfigPath(repositoryPath: string, path: string): string {
    return withForwardSlashes(isAbsolute(path) ? path : join(repositoryPath, path))
}

/** True when both paths name the same file. Windows compares paths without regard to case. */
export function isSamePath(first: string, second: string): boolean {
    const [firstPath, secondPath] = [withForwardSlashes(first), withForwardSlashes(second)]
    return process.platform === 'win32'
        ? firstPath.toLowerCase() === secondPath.toLowerCase()
        : firstPath === secondPath
}

async function readOutputLines(
    git: Git,
    repositoryPath: string | undefined,
    gitArguments: string[]
): Promise<string[] | null> {
    const result = await runGit({ ...git, repositoryPath, gitArguments })
    if (result.exitCode !== 0) return null
    return result.stdout
        .toString()
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '')
}

interface SystemFileCandidates {
    /** The installed git's system file, when the git in use is the included one. */
    installed: string | null
    /** What the git in use names, or GIT_CONFIG_SYSTEM when git can't name the file. */
    reported: string | null
    /** The file of the first system setting git listed, which is all that git older than 2.42 tells. */
    listed: string | null
    platform: NodeJS.Platform
    isInIncludedGit(path: string): boolean
}

/** The file the System tab changes. Null on Windows when the only system file belongs to the included git. */
export function chooseSystemFile(candidates: SystemFileCandidates): string | null {
    const { installed, reported, listed, platform } = candidates
    if (installed !== null) return withForwardSlashes(installed)
    const own = [reported, listed].find((path) => path !== null && !candidates.isInIncludedGit(path))
    if (own != null) return withForwardSlashes(own)
    return platform === 'win32' ? null : '/etc/gitconfig'
}

async function readSystemFile(git: Git, entries: ConfigListEntry[]): Promise<string | null> {
    return chooseSystemFile({
        installed: git.installedSystemFile ?? null,
        // git older than 2.42 can't name the file, but reads the one this variable names.
        reported: (await systemSettingsFile(git)) ?? (process.env['GIT_CONFIG_SYSTEM'] || null),
        listed: entries.find((entry) => entry.scope === 'system' && entry.file !== null)?.file ?? null,
        platform: process.platform,
        isInIncludedGit
    })
}

// `git var` names the global file from git 2.42. Older git leaves the choice to the first setting read from the scope.
async function readGlobalFile(git: Git, entries: ConfigListEntry[]): Promise<string | null> {
    const paths = await readOutputLines(git, undefined, ['var', 'GIT_CONFIG_GLOBAL'])
    if (paths === null || paths.length === 0) {
        return entries.find((entry) => entry.scope === 'global' && entry.file !== null)?.file ?? null
    }
    // With a file in the home folder and one in the config folder, git writes to the one in the home folder, which is listed last.
    const homeFile = paths.at(-1)!
    const written = existsSync(homeFile) ? homeFile : (paths.find((path) => existsSync(path)) ?? homeFile)
    return withForwardSlashes(written)
}

async function readRepositoryFile(
    git: Git,
    repositoryPath: string,
    fileName: string
): Promise<string | null> {
    const lines = await readOutputLines(git, repositoryPath, ['rev-parse', '--git-path', fileName])
    const path = lines?.[0]
    return path === undefined ? null : absoluteConfigPath(repositoryPath, path)
}

/** The file that a write to each scope changes. The repository's scopes have none without a repository. */
export async function readConfigFiles(
    git: Git,
    repositoryPath: string | undefined,
    entries: ConfigListEntry[]
): Promise<Record<ConfigFileScope, string | null>> {
    const [system, global, local, worktree] = await Promise.all([
        readSystemFile(git, entries),
        readGlobalFile(git, entries),
        repositoryPath === undefined ? null : readRepositoryFile(git, repositoryPath, 'config'),
        repositoryPath === undefined ? null : readRepositoryFile(git, repositoryPath, 'config.worktree')
    ])
    return { system, global, local, worktree }
}
