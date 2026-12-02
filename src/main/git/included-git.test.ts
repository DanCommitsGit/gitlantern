import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { includedGit } from './included-git'
import { testGitPath } from './test-repository'

describe('includedGit', () => {
    it("reads the installed git's system settings file when it has one", async () => {
        const installedSettingsFile = execFileSync(testGitPath(), ['var', 'GIT_CONFIG_SYSTEM'], {
            encoding: 'utf8'
        }).trim()

        const git = await includedGit(testGitPath())

        if (existsSync(installedSettingsFile)) {
            expect(git.gitEnvironment?.['GIT_CONFIG_SYSTEM']).toBe(installedSettingsFile)
        } else {
            expect(git.gitEnvironment?.['GIT_CONFIG_SYSTEM']).not.toBe(installedSettingsFile)
        }
    })
})
