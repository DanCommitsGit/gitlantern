import { existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { setupEnvironment } from 'dugite'
import { runGit, type Git } from './run-git'

/**
 * The git that ships with GitLantern. When `installedGitPath` is a working git, the included git reads that git's
 * system settings instead of its own, so both apply the same settings.
 */
export async function includedGit(installedGitPath: string | null): Promise<Git> {
    const installedSystemFile =
        installedGitPath === null ? null : await systemSettingsFile({ gitPath: installedGitPath })
    const { env, gitLocation } = setupEnvironment(
        includedGitVariables(
            installedSystemFile,
            installedSystemFile !== null && existsSync(installedSystemFile)
        )
    )
    return { gitPath: gitLocation, gitEnvironment: env, installedSystemFile }
}

/** The variables that make the included git read the installed git's system file. */
export function includedGitVariables(
    installedSystemFile: string | null,
    isPresent: boolean
): Record<string, string> {
    // On macOS and Linux the included git's own file holds its defaults and includes /etc/gitconfig. Naming
    // /etc/gitconfig here would drop those defaults.
    return installedSystemFile !== null && isPresent && installedSystemFile !== '/etc/gitconfig'
        ? { GIT_CONFIG_SYSTEM: installedSystemFile }
        : {}
}

/** True for a file inside the folder of the git that ships with GitLantern. */
export function isInIncludedGit(filePath: string): boolean {
    // The program is in the folder's cmd or bin folder.
    const folder = `${dirname(dirname(setupEnvironment({}).gitLocation)).replaceAll('\\', '/')}/`
    const path = filePath.replaceAll('\\', '/')
    return process.platform === 'win32'
        ? path.toLowerCase().startsWith(folder.toLowerCase())
        : path.startsWith(folder)
}

/** The file `git var` names for system settings, which may not exist yet. Null for git older than 2.42. */
export async function systemSettingsFile(git: Git): Promise<string | null> {
    try {
        const result = await runGit({ ...git, gitArguments: ['var', 'GIT_CONFIG_SYSTEM'] })
        const filePath = result.stdout.toString().trim()
        return result.exitCode === 0 && filePath !== '' ? filePath : null
    } catch {
        return null
    }
}
