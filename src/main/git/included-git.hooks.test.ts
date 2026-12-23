import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { includedGit } from './included-git'
import { runGit } from './run-git'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from './test-repository'

beforeAll(isolateGitEnvironment)

let repository: TestRepository | undefined
afterEach(() => {
    vi.unstubAllEnvs()
    repository?.remove()
})

describe('a hook run by the included git', () => {
    // Fails until `npm install` has run scripts/add-bash-to-included-git.mts.
    it.runIf(process.platform === 'win32')("runs in git's bash, not in WSL", async () => {
        repository = createTestRepository()
        repository.writeExecutable('.git/hooks/pre-commit', '#!/usr/bin/env bash\nuname -s > system.txt\n')

        // The PATH of an app opened from Explorer on a PC with only Windows on it. A developer's own PATH can
        // hold another bash, which would hide a missing one.
        vi.stubEnv('PATH', `${process.env['SystemRoot']}\\System32`)

        const result = await runGit({
            ...(await includedGit(null)),
            repositoryPath: repository.path,
            gitArguments: ['commit', '--allow-empty', '-m', 'first']
        })

        expect(result.stderr.toString()).toBe('')
        expect(readFileSync(join(repository.path, 'system.txt'), 'utf8')).toMatch(/^(MINGW|MSYS)/)
    })
})
