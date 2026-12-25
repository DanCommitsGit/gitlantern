import { describe, expect, it } from 'vitest'
import type { Commit } from '../../shared/history-types'
import type { FileChange, RepositoryStatus } from '../../shared/repository-types'
import { blameTargetOf, statusOfFile } from './file-history'

function status(unstaged: FileChange[] = [], staged: FileChange[] = []): RepositoryStatus {
    return {
        branchName: 'main',
        hasCommits: true,
        headHash: 'a'.repeat(40),
        upstream: null,
        remotes: [],
        branchPushRemote: null,
        allBranchesPushRemote: null,
        unstaged,
        staged,
        operation: null,
        bisect: null
    }
}

function commit(hash: string, file: FileChange): Commit {
    return {
        hash,
        parentHashes: [],
        refs: [],
        subject: '',
        body: '',
        authorName: '',
        authorEmail: '',
        authorDate: '',
        committerDate: '',
        file
    }
}

const changed = commit('c'.repeat(40), { status: 'M', path: 'a.txt' })
const deleted = commit('d'.repeat(40), { status: 'D', path: 'a.txt' })

describe('statusOfFile', () => {
    it('keeps only the changes to the one file', () => {
        const a = { status: 'M' as const, path: 'a.txt' }
        const b = { status: 'M' as const, path: 'b.txt' }
        expect(statusOfFile(status([a, b], [b]), 'a.txt')).toMatchObject({ unstaged: [a], staged: [] })
    })
})

describe('blameTargetOf', () => {
    it('blames the file on disk on the current branch', () => {
        expect(blameTargetOf('a.txt', [changed], status(), true)).toEqual({
            kind: 'working-tree',
            path: 'a.txt'
        })
    })

    it('blames a new file that has no commits yet on disk', () => {
        const added = { status: 'A' as const, path: 'a.txt' }
        expect(blameTargetOf('a.txt', [], status([], [added]), true)).toEqual({
            kind: 'working-tree',
            path: 'a.txt'
        })
    })

    it('blames the newest commit for a file deleted on disk', () => {
        const deletedOnDisk = { status: 'D' as const, path: 'a.txt' }
        expect(blameTargetOf('a.txt', [changed], status([deletedOnDisk]), true)).toEqual({
            kind: 'commit',
            path: 'a.txt',
            commitHash: changed.hash,
            fromParent: false
        })
    })

    it('blames the version before the commit that deleted the file', () => {
        expect(blameTargetOf('a.txt', [deleted, changed], status(), true)).toEqual({
            kind: 'commit',
            path: 'a.txt',
            commitHash: deleted.hash,
            fromParent: true
        })
    })

    it("blames the newest commit of a history that isn't the current branch's", () => {
        expect(blameTargetOf('a.txt', [changed], status(), false)).toMatchObject({
            kind: 'commit',
            commitHash: changed.hash
        })
    })

    it('has nothing to blame without commits or a file on disk', () => {
        expect(blameTargetOf('a.txt', [], status(), true)).toBeNull()
    })
})
