import { describe, expect, it } from 'vitest'
import type { RepositoryStatus } from '../../shared/repository-types'
import { patchOperationsOf, resolveCheckboxSelection, resolveSelectedChange } from './selected-change'

const a = { path: 'a.txt', status: 'M' as const }
const b = { path: 'b.txt', status: 'M' as const }

function status(unstaged: (typeof a)[], staged: (typeof a)[]): RepositoryStatus {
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

describe('resolveSelectedChange', () => {
    it('keeps the selected file in its list', () => {
        expect(resolveSelectedChange(status([a], [a]), { path: 'a.txt', staged: true })).toEqual({
            change: a,
            staged: true
        })
    })

    it('follows a file to the other list', () => {
        expect(resolveSelectedChange(status([], [a]), { path: 'a.txt', staged: false })).toEqual({
            change: a,
            staged: true
        })
    })

    it('falls back to the first unstaged file, then the first staged file', () => {
        expect(resolveSelectedChange(status([b], [a]), null)).toEqual({ change: b, staged: false })
        expect(resolveSelectedChange(status([], [a]), { path: 'gone.txt', staged: false })).toEqual({
            change: a,
            staged: true
        })
    })

    it('selects nothing when nothing changed', () => {
        expect(resolveSelectedChange(status([], []), null)).toBeNull()
    })
})

describe('resolveCheckboxSelection', () => {
    it('shows the staged changes of a fully staged file', () => {
        expect(resolveCheckboxSelection(status([], [a]), { path: 'a.txt', staged: false })).toEqual({
            change: a,
            staged: true
        })
    })

    it('shows the unstaged changes of a partly staged file', () => {
        expect(resolveCheckboxSelection(status([a], [a]), { path: 'a.txt', staged: true })).toEqual({
            change: a,
            staged: false
        })
    })

    it('falls back to the first file by path', () => {
        expect(resolveCheckboxSelection(status([b], [a]), null)).toEqual({ change: a, staged: true })
    })

    it('selects nothing when nothing changed', () => {
        expect(resolveCheckboxSelection(status([], []), null)).toBeNull()
    })
})

describe('patchOperationsOf', () => {
    it('offers unstage for staged changes, and restore only for tracked unstaged ones', () => {
        expect(patchOperationsOf({ change: a, staged: true })).toEqual(['unstage', 'stash-staged'])
        expect(patchOperationsOf({ change: a, staged: false })).toEqual(['stage', 'stash', 'restore'])
        expect(patchOperationsOf({ change: { ...a, status: 'A' }, staged: false })).toEqual(['stage'])
        expect(patchOperationsOf({ change: { ...a, status: 'R' }, staged: false })).toEqual([])
        expect(patchOperationsOf({ change: { path: 'n', status: '?' }, staged: false })).toEqual(['stage'])
        expect(patchOperationsOf({ change: { path: 'c', status: 'U' }, staged: false })).toEqual([])
    })
})
