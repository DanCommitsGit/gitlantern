import { describe, expect, it } from 'vitest'
import { buildPatch, type PatchDirection, type PatchFile, type PatchHunk } from './partial-patch'

const FILE: PatchFile = { path: 'src/a.txt', mode: '100644', isNew: false, isDeleted: false }
const HEADER = 'diff --git a/src/a.txt b/src/a.txt\n--- a/src/a.txt\n+++ b/src/a.txt\n'

// Lines 10-12 of the old file: one context line, one line replaced by two, and one context line.
const HUNK: PatchHunk = {
    oldStart: 10,
    oldCount: 3,
    newStart: 12,
    newCount: 4,
    lines: [' keep', '-old', '+new 1', '+new 2', ' end']
}

describe('buildPatch', () => {
    it('writes a whole hunk with its own counts', () => {
        expect(buildPatch(FILE, HUNK, null, 'forward')).toBe(
            `${HEADER}@@ -10,3 +10,4 @@\n keep\n-old\n+new 1\n+new 2\n end\n`
        )
    })

    it('keeps an unpicked removal as context and leaves out an unpicked addition when staging', () => {
        expect(buildPatch(FILE, HUNK, new Set([2]), 'forward')).toBe(
            `${HEADER}@@ -10,3 +10,4 @@\n keep\n+new 1\n old\n end\n`
        )
        expect(buildPatch(FILE, HUNK, new Set([1]), 'forward')).toBe(
            `${HEADER}@@ -10,3 +10,2 @@\n keep\n-old\n end\n`
        )
    })

    it('keeps an unpicked addition as context and leaves out an unpicked removal when unstaging or restoring', () => {
        expect(buildPatch(FILE, HUNK, new Set([3]), 'reverse')).toBe(
            `${HEADER}@@ -12,3 +12,4 @@\n keep\n new 1\n+new 2\n end\n`
        )
        expect(buildPatch(FILE, HUNK, new Set([1]), 'reverse')).toBe(
            `${HEADER}@@ -12,5 +12,4 @@\n keep\n-old\n new 1\n new 2\n end\n`
        )
    })

    it('returns null when no picked line is a change', () => {
        expect(buildPatch(FILE, HUNK, new Set([0, 4]), 'forward')).toBeNull()
        expect(buildPatch(FILE, HUNK, new Set(), 'reverse')).toBeNull()
    })

    it('counts an empty side from the line before it', () => {
        const insertion: PatchHunk = {
            oldStart: 4,
            oldCount: 0,
            newStart: 5,
            newCount: 2,
            lines: ['+a', '+b']
        }
        expect(buildPatch(FILE, insertion, new Set([1]), 'forward')).toBe(`${HEADER}@@ -4,0 +5,1 @@\n+b\n`)
        const removal: PatchHunk = { oldStart: 5, oldCount: 2, newStart: 4, newCount: 0, lines: ['-a', '-b'] }
        expect(buildPatch(FILE, removal, null, 'forward')).toBe(`${HEADER}@@ -5,2 +4,0 @@\n-a\n-b\n`)
        expect(buildPatch(FILE, removal, null, 'reverse')).toBe(`${HEADER}@@ -5,2 +4,0 @@\n-a\n-b\n`)
    })

    it('keeps carriage returns', () => {
        const crlf: PatchHunk = {
            oldStart: 1,
            oldCount: 1,
            newStart: 1,
            newCount: 1,
            lines: ['-a\r', '+b\r']
        }
        expect(buildPatch(FILE, crlf, null, 'forward')).toBe(`${HEADER}@@ -1,1 +1,1 @@\n-a\r\n+b\r\n`)
    })

    it('quotes paths with spaces or special characters for git apply', () => {
        const file = { ...FILE, path: 'my "dir"\\a b.txt' }
        expect(buildPatch(file, HUNK, null, 'forward')).toMatch(
            /^diff --git "a\/my \\"dir\\"\\\\a b.txt" "b\/my \\"dir\\"\\\\a b.txt"\n--- "a\/my/
        )
        expect(buildPatch({ ...FILE, path: 'ünïcode.txt' }, HUNK, null, 'forward')).toMatch(
            /^diff --git a\/ünïcode.txt b\/ünïcode.txt\n/
        )
    })

    describe('the order of picked lines', () => {
        // Two lines replaced by two.
        const PAIRS: PatchHunk = {
            oldStart: 1,
            oldCount: 2,
            newStart: 1,
            newCount: 2,
            lines: ['-2', '-3', '+two', '+three']
        }
        // Two lines replaced by three.
        const UNEVEN: PatchHunk = {
            oldStart: 1,
            oldCount: 2,
            newStart: 1,
            newCount: 3,
            lines: ['-total', '-save', '+taxed total', '+log', '+save user']
        }
        const written = (hunk: PatchHunk, picked: number[], direction: PatchDirection): string =>
            buildPatch(FILE, hunk, new Set(picked), direction)!.split('@@\n')[1]

        // Three lines replaced by four.
        const GROWN: PatchHunk = {
            oldStart: 1,
            oldCount: 3,
            newStart: 1,
            newCount: 4,
            lines: ['-1', '-2', '-3', '+one', '+x', '+two', '+three']
        }

        it('keeps a later new line below the unpicked lines', () => {
            expect(written(GROWN, [0, 3, 6], 'forward')).toBe('-1\n+one\n 2\n 3\n+three\n')
            expect(written(GROWN, [0, 3, 6], 'reverse')).toBe('-1\n+one\n x\n two\n+three\n')
        })

        it('puts a picked pair where the old line was', () => {
            expect(written(PAIRS, [0, 2], 'forward')).toBe('-2\n+two\n 3\n')
            expect(written(PAIRS, [1, 3], 'reverse')).toBe(' two\n-3\n+three\n')
        })

        it('puts a line picked without its partner above the partner', () => {
            expect(written(PAIRS, [2], 'forward')).toBe('+two\n 2\n 3\n')
            expect(written(PAIRS, [1], 'reverse')).toBe(' two\n-3\n three\n')
        })

        it('keeps git order when a whole side is picked', () => {
            expect(written(PAIRS, [2, 3], 'forward')).toBe(' 2\n 3\n+two\n+three\n')
            expect(written(PAIRS, [0, 1], 'reverse')).toBe('-2\n-3\n two\n three\n')
        })

        it('pairs picked lines top to bottom when the counts differ', () => {
            expect(written(UNEVEN, [0, 2], 'forward')).toBe('-total\n+taxed total\n save\n')
            expect(written(UNEVEN, [1, 4], 'reverse')).toBe(' taxed total\n log\n-save\n+save user\n')
        })
    })

    describe('no newline at end of file', () => {
        const NOTE = '\\ No newline at end of file'
        // The old file ended without a line break; the new file adds one and appends two lines.
        const APPENDED: PatchHunk = {
            oldStart: 1,
            oldCount: 1,
            newStart: 1,
            newCount: 3,
            lines: ['-last', NOTE, '+last', '+one', '+two']
        }

        it('keeps the note after a picked line', () => {
            expect(buildPatch(FILE, APPENDED, null, 'forward')).toBe(
                `${HEADER}@@ -1,1 +1,3 @@\n-last\n${NOTE}\n+last\n+one\n+two\n`
            )
        })

        it('keeps the note on context that stays last', () => {
            const hunk: PatchHunk = {
                oldStart: 1,
                oldCount: 2,
                newStart: 1,
                newCount: 2,
                lines: ['-a', '+b', ' end', NOTE]
            }
            expect(buildPatch(FILE, hunk, new Set([1]), 'forward')).toBe(
                `${HEADER}@@ -1,2 +1,3 @@\n a\n+b\n end\n${NOTE}\n`
            )
        })

        it('splits an unpicked removal without a line break when staged lines follow it', () => {
            expect(buildPatch(FILE, APPENDED, new Set([3]), 'forward')).toBe(
                `${HEADER}@@ -1,1 +1,2 @@\n-last\n${NOTE}\n+last\n+one\n`
            )
        })

        it('keeps an unpicked removal without a line break as context when nothing follows it', () => {
            const hunk: PatchHunk = {
                oldStart: 1,
                oldCount: 2,
                newStart: 1,
                newCount: 1,
                lines: ['-x', '-last', NOTE, '+last']
            }
            expect(buildPatch(FILE, hunk, new Set([0]), 'forward')).toBe(
                `${HEADER}@@ -1,2 +1,1 @@\n-x\n last\n${NOTE}\n`
            )
        })

        it('gives a restored last line a line break when lines follow it', () => {
            const replaced: PatchHunk = {
                oldStart: 1,
                oldCount: 1,
                newStart: 1,
                newCount: 1,
                lines: ['-a', NOTE, '+b', NOTE]
            }
            expect(buildPatch(FILE, replaced, new Set([0]), 'reverse')).toBe(
                `${HEADER}@@ -1,2 +1,1 @@\n-a\n b\n${NOTE}\n`
            )
            expect(buildPatch(FILE, replaced, new Set([2]), 'forward')).toBe(
                `${HEADER}@@ -1,1 +1,2 @@\n-a\n${NOTE}\n+a\n+b\n${NOTE}\n`
            )
        })
    })

    describe('new and deleted files', () => {
        const NEW_FILE = { ...FILE, isNew: true }
        const ADDED: PatchHunk = {
            oldStart: 0,
            oldCount: 0,
            newStart: 1,
            newCount: 3,
            lines: ['+a', '+b', '+c']
        }
        const DELETED_FILE = { ...FILE, isDeleted: true }
        const REMOVED: PatchHunk = {
            oldStart: 1,
            oldCount: 3,
            newStart: 0,
            newCount: 0,
            lines: ['-a', '-b', '-c']
        }

        it('stages some lines of a new file as a new file', () => {
            expect(buildPatch(NEW_FILE, ADDED, new Set([0, 2]), 'forward')).toBe(
                'diff --git a/src/a.txt b/src/a.txt\nnew file mode 100644\n--- /dev/null\n+++ b/src/a.txt\n' +
                    '@@ -0,0 +1,2 @@\n+a\n+c\n'
            )
        })

        it('unstages a whole new file by removing it, and some lines by changing it', () => {
            expect(buildPatch(NEW_FILE, ADDED, null, 'reverse')).toBe(
                'diff --git a/src/a.txt b/src/a.txt\nnew file mode 100644\n--- /dev/null\n+++ b/src/a.txt\n' +
                    '@@ -0,0 +1,3 @@\n+a\n+b\n+c\n'
            )
            expect(buildPatch(NEW_FILE, ADDED, new Set([1]), 'reverse')).toBe(
                `${HEADER}@@ -1,2 +1,3 @@\n a\n+b\n c\n`
            )
        })

        it('stages a whole deletion as a deletion, and some lines as a change', () => {
            expect(buildPatch(DELETED_FILE, REMOVED, null, 'forward')).toBe(
                'diff --git a/src/a.txt b/src/a.txt\ndeleted file mode 100644\n--- a/src/a.txt\n+++ /dev/null\n' +
                    '@@ -1,3 +0,0 @@\n-a\n-b\n-c\n'
            )
            expect(buildPatch(DELETED_FILE, REMOVED, new Set([1]), 'forward')).toBe(
                `${HEADER}@@ -1,3 +1,2 @@\n a\n-b\n c\n`
            )
        })

        it('brings back some lines of a deleted file as a new file', () => {
            expect(buildPatch(DELETED_FILE, REMOVED, new Set([1]), 'reverse')).toBe(
                'diff --git a/src/a.txt b/src/a.txt\ndeleted file mode 100644\n--- a/src/a.txt\n+++ /dev/null\n' +
                    '@@ -1,1 +0,0 @@\n-b\n'
            )
        })
    })
})
