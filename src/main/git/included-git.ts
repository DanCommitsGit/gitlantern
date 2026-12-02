import { existsSync } from 'node:fs'
import { setupEnvironment } from 'dugite'
import { runGit, type Git } from './run-git'

/**
 * The git that ships with GitLantern. When `installedGitPath` is a working git, the included git reads that git's
 * system settings instead of its own, so both apply the same settings.
 */
export async function includedGit(installedGitPath: string | null): Promise<Git> {
    const systemSettings = installedGitPath === null ? null : await systemSettingsFile(installedGitPath)
    const { env, gitLocation } = setupEnvironment(
        systemSettings === null ? {} : { GIT_CONFIG_SYSTEM: systemSettings }
    )
    return { gitPath: gitLocation, gitEnvironment: env }
}

// `git var GIT_CONFIG_SYSTEM` exists from git 2.42, so an older git gives null.
async function systemSettingsFile(gitPath: string): Promise<string | null> {
    try {
        const result = await runGit({ gitPath, gitArguments: ['var', 'GIT_CONFIG_SYSTEM'] })
        const filePath = result.stdout.toString().trim()
        return result.exitCode === 0 && existsSync(filePath) ? filePath : null
    } catch {
        return null
    }
}
