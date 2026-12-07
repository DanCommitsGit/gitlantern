import { describe, expect, it } from 'vitest'
import {
    requireBoolean,
    requireCommitHash,
    requireCount,
    requireFileChange,
    requireLogScope,
    requireNonEmptyStrings,
    requireNonEmptyString,
    requirePatchRequest,
    requireSeverity,
    requireString,
    requireTagName,
    requireTagRequest
} from './ipc-validation'

describe('IPC validation', () => {
    it('accepts valid values', () => {
        expect(requireString('a')).toBe('a')
        expect(requireBoolean(false)).toBe(false)
        expect(requireNonEmptyStrings(['a', 'b'])).toEqual(['a', 'b'])
        expect(requireCount(0)).toBe(0)
        expect(requireCommitHash('a'.repeat(40))).toBe('a'.repeat(40))
        expect(requireLogScope('first-parent')).toBe('first-parent')
        expect(requireSeverity('warning')).toBe('warning')
        expect(requireNonEmptyString('a')).toBe('a')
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
        ['an unknown log scope', () => requireLogScope('everything')],
        ['an unknown severity', () => requireSeverity('info')],
        ['an empty string as a non-empty string', () => requireNonEmptyString('')],
        ['null as a change', () => requireFileChange(null)],
        ['an unknown status', () => requireFileChange({ path: 'a', status: 'X' })],
        ['a change without a path', () => requireFileChange({ status: 'M' })],
        ['a non-string original path', () => requireFileChange({ path: 'a', status: 'R', originalPath: 1 })],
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
})
