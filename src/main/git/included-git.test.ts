import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { includedGit, includedGitVariables, isInIncludedGit } from './included-git'
import { testGitPath } from './test-repository'

describe('includedGit', () => {
    it("keeps its own system file when the installed git's is missing or is /etc/gitconfig", () => {
        expect(includedGitVariables('/etc/gitconfig', true)).toEqual({})
        expect(includedGitVariables('/opt/git/etc/gitconfig', false)).toEqual({})
        expect(includedGitVariables(null, false)).toEqual({})
        expect(includedGitVariables('/opt/git/etc/gitconfig', true)).toEqual({
            GIT_CONFIG_SYSTEM: '/opt/git/etc/gitconfig'
        })
    })

    it('knows which files are its own', async () => {
        const { gitPath } = await includedGit(null)

        expect(isInIncludedGit(join(dirname(dirname(gitPath)), 'etc', 'gitconfig'))).toBe(true)
        expect(isInIncludedGit('/etc/gitconfig')).toBe(false)
    })

    it("reads the installed git's system settings file when it has one", async () => {
        const installedSettingsFile = execFileSync(testGitPath(), ['var', 'GIT_CONFIG_SYSTEM'], {
            encoding: 'utf8'
        }).trim()

        const git = await includedGit(testGitPath())

        if (existsSync(installedSettingsFile) && installedSettingsFile !== '/etc/gitconfig') {
            expect(git.gitEnvironment?.['GIT_CONFIG_SYSTEM']).toBe(installedSettingsFile)
        } else {
            expect(git.gitEnvironment?.['GIT_CONFIG_SYSTEM']).not.toBe(installedSettingsFile)
        }
        expect(git.installedSystemFile).toBe(installedSettingsFile || null)
    })
})
