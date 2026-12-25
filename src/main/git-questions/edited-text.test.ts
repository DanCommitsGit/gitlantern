import { describe, expect, it } from 'vitest'
import { readEditedText, type CommentStyle } from './edited-text'

const STYLE: CommentStyle = { prefix: '#', cleanupSetting: null, cleanupOption: null }
const SCISSORS = '# ------------------------ >8 ------------------------'

function shownMessage(text: string, style: Partial<CommentStyle> = {}): string {
    return readEditedText(Buffer.from(text), 'commit-message', { ...STYLE, ...style }).shown
}

describe('readEditedText', () => {
    it("leaves git's comments and the diff below a scissors line out of a message", () => {
        expect(shownMessage(`Title\n\n# Please enter\n${SCISSORS}\ndiff --git a b\n`)).toBe('Title')
    })

    it('keeps every line above the scissors line with cleanup=scissors', () => {
        const style = { cleanupSetting: 'scissors' }
        expect(shownMessage(`Title\n# kept\n${SCISSORS}\n# Please enter\n`, style)).toBe('Title\n# kept')
    })

    it.each([
        ['commit-message', null, null, '#'],
        ['commit-message', 'verbatim', null, null],
        ['commit-message', 'verbatim', 'strip', '#'],
        ['merge-message', null, 'whitespace', null],
        ['tag-message', 'verbatim', null, '#'],
        ['note', 'verbatim', 'verbatim', '#'],
        ['rebase-list', null, null, null]
    ] as const)(
        'says which lines of a %s git drops with cleanup %s and --cleanup %s',
        (purpose, cleanupSetting, cleanupOption, commentPrefix) => {
            const style = { ...STYLE, cleanupSetting, cleanupOption }
            expect(readEditedText(Buffer.from(''), purpose, style).commentPrefix).toBe(commentPrefix)
        }
    )

    it('finds the character git picked when the comment prefix is auto', () => {
        expect(shownMessage('# Title\n\n; Please enter\n', { prefix: 'auto' })).toBe('# Title')
    })

    it('gives a file that is not UTF-8 its bytes back', () => {
        const contents = Buffer.from([0x23, 0xe9, 0x0a, 0x61, 0x0a])
        const { shown, contentsOf } = readEditedText(contents, 'hunk', STYLE)
        expect(contentsOf(shown)).toEqual(contents)
    })

    it('keeps the line ends of a file with both kinds', () => {
        const contents = Buffer.from('@@ -1 +1 @@\n-a\r\n+b\r\n')
        const { shown, contentsOf } = readEditedText(contents, 'hunk', STYLE)
        expect(shown).toBe('@@ -1 +1 @@\n-a\n+b\n')
        expect(contentsOf(shown.replace('+b', '+c')).toString()).toBe('@@ -1 +1 @@\n-a\r\n+c\r\n')
    })
})
