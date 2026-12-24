import { describe, expect, it } from 'vitest'
import { withoutGitComments, withoutMergeComments } from './git-comments'

const squash = (mark: string): string =>
    [
        `${mark} This is a combination of 2 commits.`,
        `${mark} This is the 1st commit message:`,
        '',
        'First',
        '',
        `${mark} This is the commit message #2:`,
        '',
        'Second',
        ''
    ].join('\n')

describe('withoutGitComments', () => {
    it('keeps every line git did not add', () => {
        const message = '#12 Fix login\n\n# Heading\n- one\n'

        expect(withoutGitComments(message)).toBe(message)
    })

    it.each(['#', ';', '//'])('takes the note of conflicted files off the end, commented with %s', (mark) => {
        const message = `#12 Fix login\n\n# Heading\n\n${mark} Conflicts:\n${mark}\tf.txt\n${mark}\tg.txt\n`

        expect(withoutGitComments(message)).toBe('#12 Fix login\n\n# Heading\n')
    })

    it.each(['#', ';'])('takes the scissors block off the end, commented with %s', (mark) => {
        const message = [
            '#12 Fix login',
            '',
            `${mark} ------------------------ >8 ------------------------`,
            `${mark} Do not modify or remove the line above.`,
            `${mark} Everything below it will be ignored.`,
            mark,
            `${mark} Conflicts:`,
            `${mark}\tf.txt`,
            ''
        ].join('\n')

        expect(withoutGitComments(message)).toBe('#12 Fix login\n')
    })

    it.each(['#', ';'])('takes every comment out of a squash message, commented with %s', (mark) => {
        expect(withoutGitComments(squash(mark), true)).toBe('\nFirst\n\n\nSecond\n')
    })

    it('leaves a message that only looks like a squash message outside a squash', () => {
        const message = '- one\n- two\n\nthree\n'

        expect(withoutGitComments(message)).toBe(message)
    })

    it('leaves a title starting with the comment character during a squash', () => {
        const message = '#12 Fix login\n\n# Heading\n'

        expect(withoutGitComments(message, true)).toBe(message)
    })
})

describe('withoutMergeComments', () => {
    it.each(['#', ';'])("takes a merged tag's signature out, commented with %s", (mark) => {
        const message = [
            "Merge tag 'v1'",
            '',
            'Version 1',
            '',
            `${mark} -----BEGIN SSH SIGNATURE-----`,
            `${mark} U1NIU0lHAAAAAQAAADMA`,
            `${mark} -----END SSH SIGNATURE-----`,
            `${mark} Good "git" signature for ada@example.com`,
            '',
            `${mark} Conflicts:`,
            `${mark}\tf.txt`,
            ''
        ].join('\n')

        expect(withoutMergeComments(message).trim()).toBe("Merge tag 'v1'\n\nVersion 1")
    })

    it('keeps the comment lines of any other merge message', () => {
        const message = "#12 Merge branch 'side'\n\n# Heading\n"

        expect(withoutMergeComments(message)).toBe(message)
    })
})
