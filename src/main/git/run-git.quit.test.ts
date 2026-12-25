import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, realpathSync } from 'node:fs'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { endProcesses, gitProcessesNaming, type GitProcess } from './test-processes'
import { createTestRepository, isolateGitEnvironment, testGitPath } from './test-repository'

// Stands in for the app: starts a commit, then quits once the commit's hook is running.
const APP_SCRIPT = `
    const { existsSync } = await import('node:fs')
    const { registerHooks } = await import('node:module')
    // The app's source imports files without their extension.
    registerHooks({
        resolve(specifier, context, nextResolve) {
            let found
            try {
                found = nextResolve(specifier, context)
            } catch (error) {
                if (!specifier.startsWith('.')) throw error
                found = nextResolve(specifier + '.ts', context)
            }
            // package.json names no module type, and without one Node warns.
            return found.url.endsWith('.ts') ? { ...found, format: 'module-typescript' } : found
        }
    })
    const [sourceUrl, startedBy, gitPath, repositoryPath, hookRunningFile] = process.argv.slice(1)
    const gitArguments = ['commit', '--allow-empty', '-m', 'Made after the app quit']
    if (startedBy === 'runGit') {
        const { runGit } = await import(sourceUrl + 'run-git.ts')
        void runGit({ gitPath, repositoryPath, gitArguments })
    } else {
        const { GitStream } = await import(sourceUrl + 'git-stream.ts')
        new GitStream({ gitPath, repositoryPath }, gitArguments)
    }
    setInterval(() => existsSync(hookRunningFile) && process.exit(0), 20)
`

// Keeps the commit waiting until the test writes \`release\`.
const HOOK_SCRIPT = `
    const { existsSync, writeFileSync } = require('node:fs')
    const { join } = require('node:path')
    writeFileSync(join(__dirname, 'hook-running'), '')
    setInterval(() => existsSync(join(__dirname, 'release')) && process.exit(0), 20)
`

describe.runIf(process.platform === 'win32')('quitting the app', () => {
    beforeAll(() => {
        isolateGitEnvironment()
    })

    it.each(['runGit', 'GitStream'])('lets a git that %s started finish', async (startedBy) => {
        const repository = createTestRepository()
        const withForwardSlashes = (filePath: string): string => filePath.replaceAll('\\', '/')
        repository.writeFile('hook.cjs', HOOK_SCRIPT)
        repository.writeExecutable(
            '.git/hooks/pre-commit',
            `#!/bin/sh\n"${withForwardSlashes(process.execPath)}" "${withForwardSlashes(join(repository.path, 'hook.cjs'))}"\n`
        )
        const gitPath = realpathSync.native(testGitPath())
        const hookRunningFile = join(repository.path, 'hook-running')
        const processesInRepository = (): GitProcess[] => gitProcessesNaming(basename(repository.path))
        try {
            const app = spawn(
                process.execPath,
                [
                    '--input-type=module',
                    '-e',
                    APP_SCRIPT,
                    pathToFileURL(import.meta.dirname).href + '/',
                    startedBy,
                    gitPath,
                    repository.path,
                    hookRunningFile
                ],
                { stdio: ['ignore', 'inherit', 'inherit'] }
            )
            await once(app, 'exit')
            expect(existsSync(hookRunningFile)).toBe(true)

            // The git the app started is still running. Git for Windows' launcher starts a second git, which finishes
            // the commit even without `detached`, so the launcher itself has to be checked.
            expect(processesInRepository().map((found) => found.programPath.toLowerCase())).toContain(
                gitPath.toLowerCase()
            )

            repository.writeFile('release', '')
            await expect
                .poll(() => repository.git('rev-list', '--all', '--count').trim(), { timeout: 30_000 })
                .toBe('1')
        } finally {
            repository.writeFile('release', '')
            await expect
                .poll(processesInRepository, { timeout: 10_000 })
                .toEqual([])
                .catch(() => undefined)
            endProcesses(processesInRepository())
            repository.remove()
        }
    })
})
