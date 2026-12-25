import { describe, expect, it } from 'vitest'
import type { FileChange, RepositoryStatus } from '../../shared/repository-types'
import {
    displayedChangeOf,
    fileNameAndFolderOf,
    listChangedFiles,
    stagedStateOf,
    uncommittedCountsOf
} from './changed-files'

function status(unstaged: FileChange[], staged: FileChange[]): RepositoryStatus {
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

describe('listChangedFiles', () => {
    it('merges each file into one row, sorted by path', () => {
        const modified = { path: 'b.txt', status: 'M' as const }
        const added = { path: 'a.txt', status: 'A' as const }

        expect(listChangedFiles(status([modified], [modified, added]))).toEqual([
            { path: 'a.txt', staged: added },
            { path: 'b.txt', staged: modified, unstaged: modified }
        ])
    })
})

describe('fileNameAndFolderOf', () => {
    it.each([
        ['src/components/App.tsx', 'App.tsx', 'src/components'],
        ['README.md', 'README.md', ''],
        ['vendor/library/', 'library/', 'vendor'],
        ['library/', 'library/', '']
    ])('splits %s', (path, name, folder) => {
        expect(fileNameAndFolderOf(path)).toEqual({ name, folder })
    })
})

describe('stagedStateOf', () => {
    const change = { path: 'a.txt', status: 'M' as const }

    it.each([
        [{ path: 'a.txt', unstaged: change }, 'unstaged'],
        [{ path: 'a.txt', staged: change, unstaged: change }, 'partly-staged'],
        [{ path: 'a.txt', staged: change }, 'staged']
    ])('reads %o as %s', (file, state) => {
        expect(stagedStateOf(file)).toBe(state)
    })
})

describe('displayedChangeOf', () => {
    it('shows the staged status of a partly staged file', () => {
        const added = { path: 'a.txt', status: 'A' as const }
        expect(displayedChangeOf({ path: 'a.txt', staged: added, unstaged: { ...added, status: 'M' } })).toBe(
            added
        )
    })

    it('shows a deletion made after staging', () => {
        const deleted = { path: 'a.txt', status: 'D' as const }
        expect(
            displayedChangeOf({ path: 'a.txt', staged: { ...deleted, status: 'M' }, unstaged: deleted })
        ).toBe(deleted)
    })
})

describe('uncommittedCountsOf', () => {
    it('counts conflicts apart from the other unstaged files, and counts untracked files as unstaged', () => {
        const conflict = { path: 'c.txt', status: 'U' as const }
        const modified = { path: 'm.txt', status: 'M' as const }
        const untracked = { path: 'u.txt', status: '?' as const }

        expect(uncommittedCountsOf(status([conflict, modified, untracked], [modified]))).toEqual([
            { text: '1 conflict', isConflict: true },
            { text: '2 unstaged', isConflict: false },
            { text: '1 staged', isConflict: false }
        ])
    })

    it('leaves out empty lists', () => {
        const added = { path: 'a.txt', status: 'A' as const }

        expect(uncommittedCountsOf(status([], [added, added]))).toEqual([
            { text: '2 staged', isConflict: false }
        ])
        expect(uncommittedCountsOf(status([], []))).toEqual([])
    })
})
