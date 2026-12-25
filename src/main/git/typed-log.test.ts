import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readLogArguments } from '../../shared/typed-command/read-log-arguments'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'
import { COMMIT_PAGE_SIZE } from './commit-log'
import { readTypedLog } from './typed-log'
import type { TypedLogQuery } from '../../shared/typed-command/typed-log'

const FIRST_TIME = 1_600_000_000
const COMMIT_COUNT = 2400

isolateGitEnvironment()

/** A fast-import stream of a main branch that merges a side commit every tenth commit, and `fix` ahead of main. */
function history(): string {
    const stream: string[] = []
    let mark = 0
    let time = FIRST_TIME

    function commit(branch: string, message: string, parents: number[], path: string, text: string): number {
        mark += 1
        time += 3600
        const author = mark % 3 === 0 ? 'Ada' : 'Grace'
        stream.push(
            `commit refs/heads/${branch}`,
            `mark :${mark}`,
            `committer ${author} <${author}@example.com> ${time} +0000`,
            `data ${message.length}`,
            message,
            ...parents.map((parent, index) => `${index === 0 ? 'from' : 'merge'} :${parent}`),
            `M 100644 inline ${path}`,
            `data ${text.length}`,
            text
        )
        return mark
    }

    let tip = commit('main', 'start', [], 'app.txt', 'start\n')
    for (let i = 1; i < COMMIT_COUNT; i++) {
        const text = i % 2 === 0 ? `needle ${i}\n` : `hay ${i}\n`
        const path = i % 4 === 0 ? 'other.txt' : 'app.txt'
        if (i % 10 === 0) {
            const side = commit('side', `side ${i}`, [tip], 'side.txt', text)
            tip = commit('main', `merge ${i}`, [tip, side], 'side.txt', text)
        } else {
            tip = commit('main', i % 7 === 0 ? `fix bug ${i}` : `change ${i}`, [tip], path, text)
        }
    }
    let fixTip = tip
    for (let i = 0; i < 250; i++) {
        fixTip = commit('fix', `on fix ${i}`, [fixTip], 'fix.txt', `needle fix ${i}\n`)
    }
    return `${stream.join('\n')}\n`
}

describe('readTypedLog', () => {
    let repository: TestRepository

    beforeAll(() => {
        repository = createTestRepository()
        execFileSync(testGitPath(), ['-C', repository.path, 'fast-import', '--quiet'], { input: history() })
        repository.git('reset', '-q', '--hard', 'main')
    }, 60_000)

    afterAll(() => repository.remove())

    function query(typed: string, showsGraph = false): TypedLogQuery {
        const read = readLogArguments(typed === '' ? [] : typed.split(' '))!
        return { listArguments: read.listArguments, limit: read.limit, showsGraph }
    }

    async function listedHashes(typed: string, showsGraph = false): Promise<string[]> {
        const gitRepository = { gitPath: testGitPath(), repositoryPath: repository.path }
        const hashes: string[] = []
        let hasMore = true
        while (hasMore) {
            const page = await readTypedLog(gitRepository, query(typed, showsGraph), hashes.length, 0)
            hashes.push(...page.commits.map((commit) => commit.hash))
            hasMore = page.hasMore
        }
        return hashes
    }

    function gitHashes(typed: string, ...ownOptions: string[]): string[] {
        const typedArguments = typed === '' ? [] : typed.split(' ')
        return repository
            .git('log', ...ownOptions, '--format=%H', ...typedArguments)
            .split('\n')
            .filter(Boolean)
    }

    it.each([
        '--author=Ada',
        '--author Ada --no-merges',
        '--since=2020-09-20',
        '--grep=change',
        '--grep fix --grep merge',
        '-S needle',
        '-Sneedle --skip=3',
        '-G need',
        '-n 3',
        '-n 450',
        '-S needle -n 250',
        '--diff-filter=M',
        'main..fix',
        '--no-merges',
        '-- app.txt',
        '--all -- side.txt'
    ])(
        'lists the commits of git log %s',
        async (typed) => {
            const expected = gitHashes(typed)
            expect(expected.length).toBeGreaterThan(typed === '-n 3' ? 2 : COMMIT_PAGE_SIZE)
            expect(await listedHashes(typed)).toEqual(expected)
        },
        30_000
    )

    it('orders parents after children when the graph shows', async () => {
        expect(await listedHashes('--all', true)).toEqual(gitHashes('--all', '--topo-order'))
    })

    it('lists nothing when no commit matches', async () => {
        expect(await listedHashes('--author=Nobody')).toEqual([])
    })

    it("fails with git's error for a revision git can't read", async () => {
        await expect(listedHashes('nosuch')).rejects.toThrow("ambiguous argument 'nosuch'")
    })

    it.each([
        ['--output=written.txt'],
        ['--ext-diff'],
        ['-p'],
        ['-n', '3'],
        ['--graph'],
        ['-S', ''],
        ['--grep'],
        ['--exec=anything']
    ])('refuses %s', async (...listArguments) => {
        const gitRepository = { gitPath: testGitPath(), repositoryPath: repository.path }
        const read = readTypedLog(gitRepository, { listArguments, limit: null, showsGraph: false }, 0, 0)
        await expect(read).rejects.toThrow("GitLantern can't list commits for these git log options")
    })

    // git reads `--source` on its own even after a flag that takes a value, unless the two are one word.
    it.each(['--grep', '-S', '--since', '--author', '--skip', '--exclude'])(
        'never lets git read the value of %s as an option',
        async (flag) => {
            const typed = `${flag} --source ${flag} --output=written.txt`
            await listedHashes(typed).catch(() => {})
            expect(existsSync(join(repository.path, 'written.txt'))).toBe(false)
        }
    )
})
