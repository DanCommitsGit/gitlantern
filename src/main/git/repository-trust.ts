import { readdir } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { isProgramSetting } from '../../shared/program-settings'
import { readConfigList } from './config-list'
import { runGit, type GitRepository } from './run-git'

export type RepositoryProgram =
    { kind: 'setting'; name: string; value: string } | { kind: 'hook'; name: string }

const REPOSITORY_SCOPES = new Set<string>(['local', 'worktree'])

async function listHookNames(hooksFolder: string): Promise<string[]> {
    try {
        const entries = await readdir(hooksFolder, { withFileTypes: true })
        return (
            entries
                .filter((entry) => !entry.isDirectory() && !entry.name.endsWith('.sample'))
                .map((entry) => entry.name)
                // The trust fingerprint hashes this list, and readdir order differs between filesystems.
                .sort()
        )
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
        throw error
    }
}

function expectSuccess(result: { exitCode: number; stderr: Buffer }): void {
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
}

export async function findRepositoryPrograms(repository: GitRepository): Promise<RepositoryProgram[]> {
    const settings = (await readConfigList(repository, repository.repositoryPath)).filter(({ scope }) =>
        REPOSITORY_SCOPES.has(scope)
    )

    const hooksPathResult = await runGit({
        ...repository,
        gitArguments: ['rev-parse', '--git-path', 'hooks']
    })
    expectSuccess(hooksPathResult)
    const hooksPath = hooksPathResult.stdout.toString().trim()
    const hooksFolder = isAbsolute(hooksPath) ? hooksPath : join(repository.repositoryPath, hooksPath)

    return [
        ...settings
            .filter(({ name, value }) => isProgramSetting(name, value))
            .map(({ name, value }): RepositoryProgram => ({ kind: 'setting', name, value })),
        ...(await listHookNames(hooksFolder)).map((name): RepositoryProgram => ({ kind: 'hook', name }))
    ]
}
