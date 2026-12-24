import { describe, expect, it, vi } from 'vitest'
import type { Commit, CommitLogPage } from '../../../shared/history-types'
import { createCommitReader, type CommitReader } from './commit-reader'

const commit = (subject: string, hash: string): Commit => ({
    hash,
    parentHashes: [],
    refs: [],
    subject,
    body: '',
    authorName: 'Ana',
    authorEmail: 'ana@example.com',
    authorDate: '2026-01-01T00:00:00Z',
    committerDate: '2026-01-01T00:00:00Z'
})

interface TestReader {
    reader: CommitReader
    answer(search: string, commits: Commit[], named?: Commit): Promise<void>
    answerPage(search: string, commits: Commit[]): Promise<void>
    failures: Map<string, (error: unknown) => void>
    onList: ReturnType<typeof vi.fn>
    onError: ReturnType<typeof vi.fn>
}

function readerWithAnswers(): TestReader {
    const answers = new Map<string, (page: CommitLogPage) => void>()
    const failures = new Map<string, (error: unknown) => void>()
    const namedAnswers = new Map<string, (commit: Commit | null) => void>()
    const onList = vi.fn()
    const onError = vi.fn()
    const reader = createCommitReader({
        readPage: (search) =>
            new Promise((resolve, reject) => {
                answers.set(search, resolve)
                failures.set(search, reject)
            }),
        readNamedCommit: (revision) => new Promise((resolve) => namedAnswers.set(revision, resolve)),
        onList,
        onRecord: vi.fn(),
        onError
    })
    const settle = (): Promise<void> => new Promise((done) => setTimeout(done))
    const answerPage = async (search: string, commits: Commit[]): Promise<void> => {
        answers.get(search)!({ commits, hasMore: false, record: null })
        await settle()
    }
    const answer = async (search: string, commits: Commit[], named?: Commit): Promise<void> => {
        namedAnswers.get(search)?.(named ?? null)
        await answerPage(search, commits)
    }
    return { reader, answer, answerPage, failures, onList, onError }
}

describe('createCommitReader', () => {
    it('drops an answer to an older search that arrives last', async () => {
        const { reader, answer, onList } = readerWithAnswers()
        reader.read('lo')
        reader.read('login')
        await answer('login', [commit('login', '1')])
        await answer('lo', [commit('logo', '2')])
        expect(onList).toHaveBeenCalledTimes(1)
        expect(onList.mock.calls[0][0].search).toBe('login')
    })

    it('drops answers and errors after closing', async () => {
        const { reader, answer, failures, onList, onError } = readerWithAnswers()
        reader.read('a')
        reader.close()
        await answer('a', [])
        failures.get('a')!(new Error('late'))
        await new Promise((done) => setTimeout(done))
        expect(onList).not.toHaveBeenCalled()
        expect(onError).not.toHaveBeenCalled()
    })

    it('lists the commit git names first, once both answers are in', async () => {
        const { reader, answer, answerPage, onList } = readerWithAnswers()
        const head = commit('Add footer', '2')
        reader.read('HEAD')
        await answerPage('HEAD', [head, commit('Add page header', '1')])
        expect(onList).not.toHaveBeenCalled()
        await answer('HEAD', [head, commit('Add page header', '1')], head)
        const [list] = onList.mock.calls[0]
        expect(list.commits.map((each: Commit) => each.subject)).toEqual(['Add footer', 'Add page header'])
        expect(list.hasExactMatch).toBe(true)
    })

    it.each(['HEAD', '@', 'HEAD~99', 'main^2', 'main@{1}'])(
        'lists nothing for %s when git names no commit',
        async (search) => {
            const { reader, answer, onList } = readerWithAnswers()
            reader.read(search)
            await answer(search, [commit(`About ${search}`, '1')])
            expect(onList.mock.calls[0][0].commits).toEqual([])
        }
    )

    it('drops a named commit that arrives for an older search', async () => {
        const { reader, answer, onList } = readerWithAnswers()
        reader.read('HEAD')
        reader.read('login')
        await answer('login', [commit('login', '1')])
        await answer('HEAD', [], commit('Add footer', '2'))
        expect(onList).toHaveBeenCalledTimes(1)
        expect(onList.mock.calls[0][0].search).toBe('login')
    })

    it('lists exact matches and hash starts before loose ones', async () => {
        const { reader, answer, onList } = readerWithAnswers()
        reader.read('abc')
        await answer('abc', [commit('a big cat', '1'), commit('other', 'abc123'), commit('the abc', '2')])
        const [list] = onList.mock.calls[0]
        expect(list.commits.map((each: Commit) => each.subject)).toEqual(['other', 'the abc', 'a big cat'])
        expect(list.hasExactMatch).toBe(true)
    })

    it('keeps an exact match older than a page of loose ones', async () => {
        const { reader, answer, onList } = readerWithAnswers()
        reader.read('abc')
        const loose = Array.from({ length: 300 }, (_, index) => commit('a big cat', String(index)))
        await answer('abc', [...loose, commit('the abc', 'old')])
        const [list] = onList.mock.calls[0]
        expect(list.commits).toHaveLength(200)
        expect(list.commits[0].subject).toBe('the abc')
    })

    it('says when there are only loose matches', async () => {
        const { reader, answer, onList } = readerWithAnswers()
        reader.read('abc')
        await answer('abc', [commit('a big cat', '1')])
        expect(onList.mock.calls[0][0].hasExactMatch).toBe(false)
    })
})
