import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { parseBranches, parseUpstream, readBranches } from './branches'
import {
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

const noRemotes = { ahead: 0, behind: 0, upstream: null, pullRemote: null, pushRemote: null }

describe('parseBranches', () => {
    it('reads ahead and behind counts, and treats a gone upstream as none', () => {
        const output = [
            'refs/heads/main\0\x001767225600\0\0\0',
            'refs/heads/feature/x\0ahead 2, behind 1\x001767225700\0\0\0',
            'refs/heads/old\0gone\x001767225500\0\0\0',
            ''
        ].join('\n')

        expect(parseBranches(output, [])).toEqual([
            { ...noRemotes, name: 'main', ahead: 0, behind: 0, committedAt: 1767225600 },
            { ...noRemotes, name: 'feature/x', ahead: 2, behind: 1, committedAt: 1767225700 },
            { ...noRemotes, name: 'old', ahead: 0, behind: 0, committedAt: 1767225500 }
        ])
    })

    it('reads the upstream, and the remotes it and a plain push use', () => {
        const output = 'refs/heads/main\0\x001767225600\0origin/main\0origin\0forgejo\n'

        expect(parseBranches(output, ['origin', 'forgejo'])).toEqual([
            {
                ...noRemotes,
                name: 'main',
                committedAt: 1767225600,
                upstream: 'origin/main',
                pullRemote: 'origin',
                pushRemote: 'forgejo'
            }
        ])
    })

    it('gives a local upstream no remote, and ignores a push remote that does not exist', () => {
        const output = 'refs/heads/fix\0\x001767225600\0main\0.\0gone\n'

        expect(parseBranches(output, ['origin'])).toMatchObject([
            { upstream: 'main', pullRemote: null, pushRemote: null }
        ])
    })
})

describe('parseUpstream', () => {
    it('reads a remote upstream with the branch name it has on the remote', () => {
        expect(
            parseUpstream('refs/remotes/origin/other\0origin/other\0origin\0refs/heads/other\0ahead 1\n')
        ).toEqual({
            ref: 'refs/remotes/origin/other',
            shortName: 'origin/other',
            remote: { name: 'origin', branchName: 'other' }
        })
    })

    it('gives a local upstream no remote', () => {
        expect(parseUpstream('refs/heads/main\0main\0.\0refs/heads/main\0\n')).toEqual({
            ref: 'refs/heads/main',
            shortName: 'main',
            remote: null
        })
    })

    it('treats no upstream and a gone upstream as none', () => {
        expect(parseUpstream('\0\0\0\0\n')).toBeNull()
        expect(
            parseUpstream('refs/remotes/origin/fix\0origin/fix\0origin\0refs/heads/fix\0gone\n')
        ).toBeNull()
    })
})

describe('readBranches', () => {
    let repository: TestRepository
    let gitPath: string

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    beforeEach(() => {
        repository = createTestRepository()
    })

    afterEach(() => {
        repository.remove()
    })

    function branches(): ReturnType<typeof readBranches> {
        return readBranches({ gitPath, repositoryPath: repository.path })
    }

    it('lists nothing before the first commit', async () => {
        await expect(branches()).resolves.toEqual([])
    })

    it('lists local branches with counts against their upstream', async () => {
        repository.git('commit', '-q', '--allow-empty', '-m', 'one')
        repository.git('branch', 'feature/x')
        repository.git('branch', '-q', '-u', 'main', 'feature/x')
        repository.git('commit', '-q', '--allow-empty', '-m', 'two')
        repository.git('tag', 'feature/x')

        await expect(branches()).resolves.toEqual([
            { ...noRemotes, name: 'feature/x', behind: 1, committedAt: 1767225600, upstream: 'main' },
            { ...noRemotes, name: 'main', committedAt: 1767225600 }
        ])
    })

    describe('with two remotes', () => {
        let origin: ReturnType<typeof createBareRemote>
        let forgejo: ReturnType<typeof createBareRemote>

        async function remotesOf(
            branchName: string
        ): Promise<{ pullRemote: string | null; pushRemote: string | null }> {
            const branch = (await branches()).find((candidate) => candidate.name === branchName)
            return { pullRemote: branch?.pullRemote ?? null, pushRemote: branch?.pushRemote ?? null }
        }

        beforeEach(() => {
            origin = createBareRemote()
            forgejo = createBareRemote()
            repository.git('commit', '-q', '--allow-empty', '-m', 'one')
            repository.git('remote', 'add', 'origin', origin.path)
            repository.git('remote', 'add', 'forgejo', forgejo.path)
            repository.git('push', '-q', '-u', 'origin', 'main')
            repository.git('branch', 'other')
        })

        afterEach(() => {
            origin.remove()
            forgejo.remove()
        })

        it('pushes to the upstream remote when no setting names another', async () => {
            expect(await remotesOf('main')).toEqual({ pullRemote: 'origin', pushRemote: 'origin' })
            expect(await remotesOf('other')).toEqual({ pullRemote: null, pushRemote: null })
        })

        it('prefers the branch setting, then the setting for all branches, then the upstream remote', async () => {
            repository.git('config', 'remote.pushDefault', 'forgejo')
            expect(await remotesOf('main')).toEqual({ pullRemote: 'origin', pushRemote: 'forgejo' })
            expect(await remotesOf('other')).toEqual({ pullRemote: null, pushRemote: 'forgejo' })

            repository.git('config', 'branch.main.pushRemote', 'origin')
            expect(await remotesOf('main')).toEqual({ pullRemote: 'origin', pushRemote: 'origin' })
            expect(await remotesOf('other')).toEqual({ pullRemote: null, pushRemote: 'forgejo' })
        })

        it('names the push remote of a branch that has no branch of that name on it yet', async () => {
            repository.git('config', 'branch.main.pushRemote', 'forgejo')

            expect(await remotesOf('main')).toEqual({ pullRemote: 'origin', pushRemote: 'forgejo' })
            expect(repository.git('ls-remote', 'forgejo', 'refs/heads/main')).toBe('')
        })

        it('ignores a push remote that is not configured', async () => {
            repository.git('config', 'branch.other.pushRemote', 'missing')

            expect(await remotesOf('other')).toEqual({ pullRemote: null, pushRemote: null })
        })
    })
})
