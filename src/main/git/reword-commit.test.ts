import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { RewriteResult } from '../../shared/rewrite-types'
import { readRawCommits } from './raw-commit'
import { rewordCommit } from './reword-commit'
import type { GitRepository } from './run-git'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'
import { writeCommits } from './write-commits'

describe('rewording a commit', () => {
    let repository: TestRepository

    function inRepository(): GitRepository {
        return { gitPath: testGitPath(), repositoryPath: repository.path }
    }

    function hashOf(revision: string): string {
        return repository.git('rev-parse', revision).trim()
    }

    function commitFile(path: string, contents: string, summary: string): void {
        repository.writeFile(path, contents)
        repository.git('add', path)
        repository.git('commit', '-qm', summary)
    }

    function messageOf(revision: string): string {
        return repository.git('log', '-1', '--format=%B', revision).trimEnd()
    }

    function reword(revision: string, summary: string, description = ''): Promise<RewriteResult> {
        return rewordCommit(inRepository(), {
            commitHash: hashOf(revision),
            headHash: hashOf('HEAD'),
            message: { summary, description },
            movesOtherBranches: false
        })
    }

    // The tree, author and message of each commit reachable from HEAD.
    function history(format = '%T %an %ae %ad %s'): string {
        return repository.git('log', '--topo-order', '--date=raw', `--format=${format}`)
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(() => {
        repository = createTestRepository()
        commitFile('first.txt', 'first\n', 'First')
        commitFile('second.txt', 'second\n', 'Second')
        commitFile('third.txt', 'third\n', 'Third')
    })

    afterEach(() => {
        repository.remove()
    })

    it('changes the message of a middle commit and keeps every file', async () => {
        const [thirdHash, secondHash, firstHash] = ['HEAD', 'HEAD~1', 'HEAD~2'].map(hashOf)
        const trees = history('%T')

        const result = await reword('HEAD~1', 'Second, reworded')

        expect(result.record).toMatchObject({
            exitCode: 0,
            typedCommand: `git rebase -i ${firstHash.slice(0, 7)}`,
            differsFromTyped: true
        })
        expect(result.newHashes).toEqual({ [secondHash]: hashOf('HEAD~1'), [thirdHash]: hashOf('HEAD') })
        expect(history('%s')).toBe('Third\nSecond, reworded\nFirst\n')
        expect(history('%T')).toBe(trees)
        expect(hashOf('HEAD~2')).toBe(firstHash)
        expect(repository.git('reflog', '-1', '--format=%gs', 'main').trim()).toBe('reword: Second, reworded')
        expect(repository.git('for-each-ref', 'refs/gitlantern')).toBe('')
    })

    it('rewords the first commit', async () => {
        const result = await reword('HEAD~2', 'First, reworded')

        expect(result.record.typedCommand).toBe('git rebase -i --root')
        expect(history('%s')).toBe('Third\nSecond\nFirst, reworded\n')
        expect(repository.git('log', '-1', '--format=%P', 'HEAD~2').trim()).toBe('')
    })

    it('rewords the commit HEAD points to', async () => {
        const parentHash = hashOf('HEAD~1')

        await reword('HEAD', 'Third, reworded', 'Why it changed.')

        expect(messageOf('HEAD')).toBe('Third, reworded\n\nWhy it changed.')
        expect(hashOf('HEAD~1')).toBe(parentHash)
    })

    it('keeps a merge resolved by hand', async () => {
        repository.git('switch', '-q', '-c', 'side', 'HEAD~1')
        commitFile('third.txt', 'side\n', 'Side')
        repository.git('switch', '-q', 'main')
        expect(() => repository.git('merge', '-q', 'side')).toThrow()
        repository.writeFile('third.txt', 'resolved by hand\n')
        repository.git('commit', '-qam', 'Merge side')
        const mergeTree = hashOf('HEAD^{tree}')

        const result = await reword('HEAD~2', 'Second, reworded')

        expect(result.record.typedCommand).toMatch(/^git rebase -i --rebase-merges /)
        expect(hashOf('HEAD^{tree}')).toBe(mergeTree)
        expect(repository.git('log', '-2', '--first-parent', '--format=%s').trim()).toBe('Merge side\nThird')
        expect(repository.git('log', '-1', '--format=%s', 'HEAD^2').trim()).toBe('Side')
        expect(hashOf('HEAD^2~1')).toBe(hashOf('HEAD~2'))
    })

    it('leaves staged, unstaged and untracked changes as they were', async () => {
        repository.writeFile('first.txt', 'staged\n')
        repository.git('add', 'first.txt')
        repository.writeFile('second.txt', 'unstaged\n')
        repository.writeFile('scratch.txt', 'untracked\n')
        const changes = (): string =>
            repository.git('status', '--porcelain') +
            repository.git('diff') +
            repository.git('diff', '--cached')
        const before = changes()

        await reword('HEAD~1', 'Second, reworded')

        expect(changes()).toBe(before)
    })

    it('keeps message lines that start with "#"', async () => {
        await reword('HEAD', 'Third', '# Not a comment')

        expect(messageOf('HEAD')).toBe('Third\n\n# Not a comment')
    })

    it('keeps the author and author date and records a new committer', async () => {
        const authored = history('%an %ae %ad')
        const committerDate = process.env['GIT_COMMITTER_DATE']
        process.env['GIT_COMMITTER_DATE'] = '2026-02-02T00:00:00Z'
        process.env['GIT_COMMITTER_NAME'] = 'New Committer'
        try {
            await reword('HEAD~1', 'Second, reworded')
        } finally {
            process.env['GIT_COMMITTER_DATE'] = committerDate
            process.env['GIT_COMMITTER_NAME'] = 'Test Committer'
        }

        expect(history('%an %ae %ad')).toBe(authored)
        expect(repository.git('log', '-2', '--date=short', '--format=%cn %cd').trim()).toBe(
            'New Committer 2026-02-02\nNew Committer 2026-02-02'
        )
    })

    it("keeps a later commit's Latin-1 message bytes and encoding", async () => {
        const messageFile = join(repository.path, '.git', 'latin-message')
        writeFileSync(messageFile, Buffer.from('Caf\xe9\n', 'latin1'))
        repository.git(
            '-c',
            'i18n.commitEncoding=ISO-8859-1',
            'commit',
            '-q',
            '--allow-empty',
            '-F',
            messageFile
        )
        const [before] = await readRawCommits(inRepository(), [hashOf('HEAD')])

        await reword('HEAD~2', 'Second, reworded')

        const [after] = await readRawCommits(inRepository(), [hashOf('HEAD')])
        expect(after.encoding).toBe('ISO-8859-1')
        expect(after.message).toEqual(before.message)
        expect(after.hash).not.toBe(before.hash)
    })

    it("converts the reworded commit's author from the commit's encoding to UTF-8", async () => {
        const commitFile = join(repository.path, '.git', 'latin-commit')
        const tree = hashOf('HEAD^{tree}')
        writeFileSync(
            commitFile,
            Buffer.from(
                `tree ${tree}\nparent ${hashOf('HEAD')}\nauthor Ren\xe9 <r@example.com> 1767225600 +0000\n` +
                    'committer C <c@example.com> 1767225600 +0000\nencoding ISO-8859-1\n\nLatin\n',
                'latin1'
            )
        )
        repository.git(
            'reset',
            '-q',
            '--soft',
            repository.git('hash-object', '-t', 'commit', '-w', commitFile).trim()
        )

        await reword('HEAD', 'Latin, reworded')

        const [reworded] = await readRawCommits(inRepository(), [hashOf('HEAD')])
        expect(reworded.encoding).toBeNull()
        expect(reworded.author.toString()).toBe('René <r@example.com> 1767225600 +0000')
    })

    it('keeps a commit that has no files empty', async () => {
        repository.git('rm', '-q', '-r', '.')
        repository.git('commit', '-qm', 'Remove everything')

        await reword('HEAD~1', 'Third, reworded')

        expect(repository.git('ls-tree', 'HEAD')).toBe('')
        expect(messageOf('HEAD')).toBe('Remove everything')
    })

    it('rewords in a repository with SHA-256 hashes', async () => {
        rmSync(join(repository.path, '.git'), { recursive: true, force: true })
        repository.git('init', '-q', '-b', 'main', '--object-format=sha256')
        repository.git('commit', '-q', '--allow-empty', '-m', 'First')

        const result = await reword('HEAD', 'First, reworded')

        expect(Object.values(result.newHashes ?? {})).toEqual([expect.stringMatching(/^[0-9a-f]{64}$/)])
        expect(messageOf('HEAD')).toBe('First, reworded')
    })

    it('makes each commit without parents a first commit', async () => {
        const tree = hashOf('HEAD^{tree}')
        const rootCommit = {
            tree,
            parents: [],
            author: Buffer.from('Test Author <author@example.com> 1767225600 +0000'),
            encoding: null,
            message: Buffer.from('Root\n')
        }

        const [, secondHash] = await writeCommits(inRepository(), [rootCommit, rootCommit], tree.length)

        expect(repository.git('log', '-1', '--format=%P', secondHash).trim()).toBe('')
    })

    it('changes nothing when the commit-msg hook refuses the message', async () => {
        repository.writeExecutable(
            '.git/hooks/commit-msg',
            '#!/bin/sh\necho "No ticket number" >&2\nexit 1\n'
        )
        const headHash = hashOf('HEAD')

        const result = await reword('HEAD~1', 'Second, reworded')

        expect(result.newHashes).toBeNull()
        expect(result.record.exitCode).not.toBe(0)
        expect(result.record.output).toBe('No ticket number')
        expect(hashOf('HEAD')).toBe(headHash)
    })

    it('commits the message as the commit-msg hook left it', async () => {
        repository.writeExecutable('.git/hooks/commit-msg', '#!/bin/sh\necho "Ticket: 12" >> "$1"\n')

        await reword('HEAD', 'Third, reworded')

        expect(messageOf('HEAD')).toBe('Third, reworded\nTicket: 12')
    })

    it('gives the post-rewrite hook each old and new hash', async () => {
        repository.writeExecutable(
            '.git/hooks/post-rewrite',
            '#!/bin/sh\necho "$1" > .git/rewritten\ncat >> .git/rewritten\n'
        )
        const oldHashes = [hashOf('HEAD~1'), hashOf('HEAD')]

        await reword('HEAD~1', 'Second, reworded')

        expect(readFileSync(join(repository.path, '.git', 'rewritten'), 'utf8')).toBe(
            `rebase\n${oldHashes[0]} ${hashOf('HEAD~1')}\n${oldHashes[1]} ${hashOf('HEAD')}\n`
        )
    })

    it('copies notes to the new commit when notes.rewriteRef is set', async () => {
        repository.git('config', 'notes.rewriteRef', 'refs/notes/commits')
        repository.git('notes', 'add', '-m', 'Reviewed')

        await reword('HEAD', 'Third, reworded')

        expect(repository.git('notes', 'show', 'HEAD').trim()).toBe('Reviewed')
    })

    it('refuses when HEAD has moved', async () => {
        const headHash = hashOf('HEAD')
        commitFile('fourth.txt', 'fourth\n', 'Fourth')
        const request = {
            commitHash: hashOf('HEAD~2'),
            headHash,
            message: { summary: 'Second, reworded', description: '' },
            movesOtherBranches: false
        }

        await expect(rewordCommit(inRepository(), request)).rejects.toThrow('The current branch moved')
        expect(messageOf('HEAD~2')).toBe('Second')
    })

    it('refuses a commit that is not on the current branch', async () => {
        repository.git('switch', '-q', '-c', 'side')
        commitFile('side.txt', 'side\n', 'Side')
        const sideHash = hashOf('HEAD')
        repository.git('switch', '-q', 'main')

        await expect(reword(sideHash, 'Side, reworded')).rejects.toThrow('not on the current branch')
    })

    it('refuses an empty message', async () => {
        await expect(reword('HEAD', '   ')).rejects.toThrow('The commit message is empty')
    })

    it('signs every rewritten commit when commit.gpgSign is on', async () => {
        repository.writeExecutable(
            '.git/fake-gpg',
            '#!/bin/sh\ncat > /dev/null\nprintf "[GNUPG:] SIG_CREATED \\n" >&2\n' +
                'printf -- "-----BEGIN PGP SIGNATURE-----\\nfake\\n-----END PGP SIGNATURE-----\\n"\n'
        )
        repository.git('config', 'gpg.program', `${repository.path.replaceAll('\\', '/')}/.git/fake-gpg`)
        repository.git('config', 'commit.gpgSign', 'true')
        const before = history()

        await reword('HEAD~1', 'Second, reworded')

        for (const revision of ['HEAD', 'HEAD~1']) {
            expect(repository.git('cat-file', 'commit', revision)).toContain(
                'gpgsig -----BEGIN PGP SIGNATURE-----'
            )
        }
        expect(history()).toBe(before.replace(' Second\n', ' Second, reworded\n'))
    })

    it('rewords with no branch checked out', async () => {
        repository.git('switch', '-q', '--detach')
        const branchHash = hashOf('main')

        await reword('HEAD~1', 'Second, reworded')

        expect(history('%s')).toBe('Third\nSecond, reworded\nFirst\n')
        expect(hashOf('main')).toBe(branchHash)
    })
})
