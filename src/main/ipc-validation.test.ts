import { describe, expect, it } from 'vitest'
import {
    requireBoolean,
    requireBranchAtRequest,
    requireCommitMessage,
    requireCommitReplay,
    requireResetRequest,
    requireCommitHash,
    requireCount,
    requireFileChange,
    requireFileSource,
    requireLogScope,
    requireNonEmptyStrings,
    requireNonEmptyString,
    requirePatchRequest,
    requireSeverity,
    requireString,
    requireSwitchTarget,
    requireRemoteName,
    requireRemoteUrl,
    requireTagName,
    requireStashReference,
    requireTagRequest
} from './ipc-validation'

describe('IPC validation', () => {
    it('accepts valid values', () => {
        expect(requireString('a')).toBe('a')
        expect(requireBoolean(false)).toBe(false)
        expect(requireNonEmptyStrings(['a', 'b'])).toEqual(['a', 'b'])
        expect(requireCount(0)).toBe(0)
        expect(requireCommitHash('a'.repeat(40))).toBe('a'.repeat(40))
        expect(requireCommitReplay('revert')).toBe('revert')
        expect(requireLogScope('first-parent')).toBe('first-parent')
        expect(requireSeverity('warning')).toBe('warning')
        expect(requireNonEmptyString('a')).toBe('a')
        expect(requireRemoteName('upstream')).toBe('upstream')
        expect(requireRemoteUrl('C:\\repos\\site.git')).toBe('C:\\repos\\site.git')
        expect(requireFileChange({ path: 'a', status: 'R', originalPath: 'b' })).toEqual({
            path: 'a',
            status: 'R',
            originalPath: 'b'
        })
    })

    it('accepts lightweight and annotated tag requests', () => {
        const commitHash = 'a'.repeat(40)
        expect(requireTagRequest({ name: 'v1', commitHash, message: null })).toEqual({
            name: 'v1',
            commitHash,
            message: null
        })
        expect(requireTagRequest({ name: 'v1', commitHash, message: 'Release', extra: 1 })).toEqual({
            name: 'v1',
            commitHash,
            message: 'Release'
        })
    })

    it('accepts a branch and a commit to switch to', () => {
        expect(requireSwitchTarget({ name: 'main', isRemote: false })).toEqual({
            name: 'main',
            isRemote: false
        })
        expect(requireSwitchTarget({ name: 'a'.repeat(40), isRemote: false, isCommit: true })).toEqual({
            name: 'a'.repeat(40),
            isRemote: false,
            isCommit: true
        })
    })

    it('accepts a branch request', () => {
        const commitHash = 'a'.repeat(40)
        expect(requireBranchAtRequest({ name: 'fix', commitHash, switchToBranch: false, extra: 1 })).toEqual({
            name: 'fix',
            commitHash,
            switchToBranch: false
        })
    })

    it('accepts a commit message and drops other fields', () => {
        expect(requireCommitMessage({ summary: 'Fix', description: '', extra: 1 })).toEqual({
            summary: 'Fix',
            description: ''
        })
    })

    it('accepts a reset request', () => {
        const commitHash = 'a'.repeat(40)
        expect(requireResetRequest({ mode: 'hard', commitHash, extra: 1 })).toEqual({
            mode: 'hard',
            commitHash
        })
    })

    it('accepts a stash by its position and commit, and nothing else', () => {
        const hash = 'a'.repeat(40)
        expect(requireStashReference({ hash, index: 1, extra: 1 })).toEqual({ hash, index: 1 })
        expect(() => requireStashReference({ hash: 'stash@{0}', index: 0 })).toThrow()
        expect(() => requireStashReference({ hash, index: -1 })).toThrow()
        expect(() => requireStashReference(null)).toThrow()
    })

    it('accepts a patch request for a whole hunk or picked lines', () => {
        const hunk = {
            header: '@@ -1 +1 @@',
            lines: [{ kind: 'added', oldLineNumber: null, newLineNumber: 1, text: 'a' }]
        }
        const change = { path: 'a', status: 'M' }
        expect(requirePatchRequest({ change, operation: 'stage', hunk, pickedLineIndexes: null })).toEqual({
            change,
            operation: 'stage',
            hunk,
            pickedLineIndexes: null
        })
        expect(
            requirePatchRequest({ change, operation: 'restore', hunk, pickedLineIndexes: [0] })
                .pickedLineIndexes
        ).toEqual([0])
    })

    it('drops properties a file change does not have', () => {
        expect(requireFileChange({ path: 'a', status: 'M', extra: 'x' })).toEqual({
            path: 'a',
            status: 'M'
        })
    })

    it.each([
        ['a number as a string', () => requireString(1)],
        ['a string as a boolean', () => requireBoolean('true')],
        ['an empty list', () => requireNonEmptyStrings([])],
        ['a list with a non-string', () => requireNonEmptyStrings(['a', 1])],
        ['a negative count', () => requireCount(-1)],
        ['a fraction as a count', () => requireCount(1.5)],
        ['a short hash', () => requireCommitHash('034eac8')],
        ['an option as a hash', () => requireCommitHash('--output=x')],
        ['an unknown reset mode', () => requireResetRequest({ mode: 'merge', commitHash: 'a'.repeat(40) })],
        ['a reset to a short hash', () => requireResetRequest({ mode: 'soft', commitHash: 'abc1234' })],
        ['a commit message without a description', () => requireCommitMessage({ summary: 'Fix' })],
        ['an unknown commit replay', () => requireCommitReplay('rebase')],
        ['an unknown log scope', () => requireLogScope('everything')],
        ['an unknown severity', () => requireSeverity('info')],
        ['an empty string as a non-empty string', () => requireNonEmptyString('')],
        ['null as a change', () => requireFileChange(null)],
        ['an unknown status', () => requireFileChange({ path: 'a', status: 'X' })],
        ['a change without a path', () => requireFileChange({ status: 'M' })],
        ['a non-string original path', () => requireFileChange({ path: 'a', status: 'R', originalPath: 1 })],
        [
            'a commit target on a short hash',
            () => requireSwitchTarget({ name: 'abc1234', isRemote: false, isCommit: true })
        ],
        [
            'a remote commit target',
            () => requireSwitchTarget({ name: 'a'.repeat(40), isRemote: true, isCommit: true })
        ],
        [
            'an option as a branch name',
            () =>
                requireBranchAtRequest({ name: '--force', commitHash: 'a'.repeat(40), switchToBranch: true })
        ],
        [
            'a branch request without the switch choice',
            () => requireBranchAtRequest({ name: 'fix', commitHash: 'a'.repeat(40) })
        ],
        [
            'an unknown patch operation',
            () =>
                requirePatchRequest({
                    change: { path: 'a', status: 'M' },
                    operation: 'add',
                    hunk: { header: '', lines: [] },
                    pickedLineIndexes: null
                })
        ],
        [
            'a negative line index',
            () =>
                requirePatchRequest({
                    change: { path: 'a', status: 'M' },
                    operation: 'stage',
                    hunk: { header: '', lines: [] },
                    pickedLineIndexes: [-1]
                })
        ],
        ['an option as a tag name', () => requireTagName('--delete')],
        ['an option as a remote name', () => requireRemoteName('--mirror')],
        ['an empty remote name', () => requireRemoteName('')],
        ['an option as a remote URL', () => requireRemoteUrl('--upload-pack=touch x')],
        ['an empty remote URL', () => requireRemoteUrl('')],
        ['a remote URL with a line break', () => requireRemoteUrl('https://example.com\n[core]')],
        ['an empty tag name', () => requireTagName('')],
        [
            'a tag request without a message',
            () => requireTagRequest({ name: 'v1', commitHash: 'a'.repeat(40) })
        ],
        [
            'a blank tag message',
            () => requireTagRequest({ name: 'v1', commitHash: 'a'.repeat(40), message: '  ' })
        ],
        [
            'a tag on a short hash',
            () => requireTagRequest({ name: 'v1', commitHash: 'abc1234', message: null })
        ]
    ])('rejects %s', (_description, validate) => {
        expect(validate).toThrow(TypeError)
    })

    it('accepts a file on disk or a git object, and nothing else, as a file source', () => {
        expect(requireFileSource({ kind: 'working-tree', path: 'a.txt', extra: 'x' })).toEqual({
            kind: 'working-tree',
            path: 'a.txt'
        })
        expect(requireFileSource({ kind: 'object', objectName: ':0:a.txt' })).toEqual({
            kind: 'object',
            objectName: ':0:a.txt'
        })
        expect(() => requireFileSource({ kind: 'working-tree', path: '' })).toThrow(TypeError)
        expect(() => requireFileSource({ kind: 'object', path: 'a.txt' })).toThrow(TypeError)
        expect(() => requireFileSource({ kind: 'file', path: 'a.txt' })).toThrow(TypeError)
        expect(() => requireFileSource(null)).toThrow(TypeError)
    })
})
