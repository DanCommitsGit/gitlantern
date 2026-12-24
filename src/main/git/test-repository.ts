import type { CommitRequest } from '../../shared/commit-options'
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { findGitPath } from './find-git'

// The variables `git rev-parse --local-env-vars` lists. Git sets them for the commands a hook or `git rebase --exec`
// runs, and they would point the tests' git commands at that repository instead of the test repository.
const REPOSITORY_VARIABLES = [
    'GIT_ALTERNATE_OBJECT_DIRECTORIES',
    'GIT_CONFIG',
    'GIT_CONFIG_PARAMETERS',
    'GIT_CONFIG_COUNT',
    'GIT_OBJECT_DIRECTORY',
    'GIT_DIR',
    'GIT_WORK_TREE',
    'GIT_IMPLICIT_WORK_TREE',
    'GIT_GRAFT_FILE',
    'GIT_INDEX_FILE',
    'GIT_NO_REPLACE_OBJECTS',
    'GIT_REPLACE_REF_BASE',
    'GIT_PREFIX',
    'GIT_SHALLOW_FILE',
    'GIT_COMMON_DIR'
]

export function isolateGitEnvironment(): void {
    for (const variable of REPOSITORY_VARIABLES) delete process.env[variable]
    // The search for a bare command name reads this from the parent process, not the child's env.
    delete process.env['NoDefaultCurrentDirectoryInExePath']
    // Git runs the program in GIT_ASKPASS or SSH_ASKPASS to ask for a password even with terminal prompts off, so a test
    // that expects a fetch to fail would hang until it times out.
    delete process.env['GIT_ASKPASS']
    delete process.env['SSH_ASKPASS']
    process.env['GIT_CONFIG_NOSYSTEM'] = '1'
    process.env['GIT_CONFIG_GLOBAL'] = process.platform === 'win32' ? 'NUL' : '/dev/null'
    process.env['GIT_AUTHOR_NAME'] = 'Test Author'
    process.env['GIT_AUTHOR_EMAIL'] = 'author@example.com'
    process.env['GIT_AUTHOR_DATE'] = '2026-01-01T00:00:00Z'
    process.env['GIT_COMMITTER_NAME'] = 'Test Committer'
    process.env['GIT_COMMITTER_EMAIL'] = 'committer@example.com'
    process.env['GIT_COMMITTER_DATE'] = '2026-01-01T00:00:00Z'
}

export function testGitPath(): string {
    const gitPath = findGitPath()
    if (gitPath === null) throw new Error('These tests need git on PATH')
    return gitPath
}

// An empty bare repository to use as a remote; call remove() when done.
export function createBareRemote(): { path: string; remove(): void } {
    const path = realpathSync.native(mkdtempSync(join(tmpdir(), 'gitlantern-remote-')))
    execFileSync(testGitPath(), ['-C', path, 'init', '-q', '--bare', '-b', 'main'], {
        stdio: 'ignore'
    })
    return { path, remove: () => rmSync(path, { recursive: true, force: true, maxRetries: 5 }) }
}

export interface TestRepository {
    path: string
    git(...gitArguments: string[]): string
    writeFile(relativePath: string, contents: string): void
    writeExecutable(relativePath: string, contents: string): void
    remove(): void
}

export function createTestRepository(folderPrefix = 'gitlantern-test-'): TestRepository {
    // Only the native call expands Windows short names such as RUNNER~1, which git reports in full.
    const path = realpathSync.native(mkdtempSync(join(tmpdir(), folderPrefix)))
    const gitPath = testGitPath()

    const repository: TestRepository = {
        path,
        git: (...gitArguments) =>
            execFileSync(gitPath, ['-C', path, ...gitArguments], {
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'pipe']
            }),
        writeFile: (relativePath, contents) => {
            const filePath = join(path, relativePath)
            mkdirSync(dirname(filePath), { recursive: true })
            writeFileSync(filePath, contents)
        },
        writeExecutable: (relativePath, contents) => {
            repository.writeFile(relativePath, contents)
            chmodSync(join(path, relativePath), 0o755)
        },
        remove: () => rmSync(path, { recursive: true, force: true, maxRetries: 5 })
    }

    repository.git('init', '-q', '-b', 'main')
    return repository
}

// A plain new commit with this message and no options.
export function commitRequest(summary: string, description: string): CommitRequest {
    return { summary, description, amend: false, keepMessage: false, options: [] }
}
