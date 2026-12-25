import { describe, expect, it } from 'vitest'
import { cleanPastedText } from '../../../shared/typed-command/clean-pasted-text'
import { readTypedCommand } from '../../../shared/typed-command/read-typed-command'
import {
    isOnlyGit,
    isPastedCommand,
    isTypedCommand,
    oneLine,
    pastedBreaks,
    problemText
} from './typed-line-text'

describe('isTypedCommand', () => {
    it.each([
        ['git ', true],
        ['git push', true],
        ['git', false],
        ['Git settings', false],
        ['gitk', false]
    ])('is %s for git mode: %s', (query, expected) => {
        expect(isTypedCommand(query, { platform: 'linux' })).toBe(expected)
    })

    it('has no command in "git" and spaces', () => {
        expect(isOnlyGit('git   ', { platform: 'linux' })).toBe(true)
        expect(isOnlyGit('git s', { platform: 'linux' })).toBe(false)
    })
})

describe('problemText', () => {
    it.each([
        ['git commit -m "Fix', 'Close the quote to run this command'],
        ['git switch <branch>', 'Replace <branch> with a real value'],
        ['npm test', 'Only git commands can run here']
    ])('says why %s can not run', (line, expected) => {
        const typed = readTypedCommand(line, { platform: 'linux' })
        expect(typed.kind === 'problem' && problemText(typed)).toBe(expected)
    })
})

describe('isPastedCommand', () => {
    const clean = (text: string): string => cleanPastedText(text, { platform: 'linux' })

    it('cleans a git command pasted anywhere, and anything pasted into an empty box', () => {
        expect(isPastedCommand('git log ', clean('$ git status'), { platform: 'linux' })).toBe(true)
        expect(isPastedCommand('', clean('merge fix'), { platform: 'linux' })).toBe(true)
        expect(isPastedCommand('git log ', clean('main'), { platform: 'linux' })).toBe(false)
    })
})

describe('a git command as git reads it', () => {
    it.each([
        ['win32', ' git push', true],
        ['win32', 'GIT push', true],
        ['win32', 'git.exe push', true],
        ['win32', 'gitk --all', false],
        ['linux', ' git push', true],
        ['linux', 'GIT push', false]
    ] as const)('is git mode on %s for "%s": %s', (platform, query, expected) => {
        expect(isTypedCommand(query, { platform })).toBe(expected)
    })
})

describe('pastedBreaks', () => {
    const options = { platform: 'linux' } as const

    it('keeps the line breaks inside quotes of a git command', () => {
        expect(pastedBreaks('git commit -m "', 'Title\r\n\r\nBody', options)).toBe('Title\n\nBody')
        expect(pastedBreaks('', 'git commit -m "a\nb"\nmain', options)).toBe('git commit -m "a\nb" main')
    })

    it('turns any other line break into a space', () => {
        expect(pastedBreaks('git add ', 'a.txt\nb.txt', options)).toBe('a.txt b.txt')
        expect(pastedBreaks('open "', 'a\nb', options)).toBe('a b')
    })
})

describe('oneLine', () => {
    it('marks each line break', () => {
        expect(oneLine('a\n\nb')).toBe('a \u21b5  \u21b5 b')
    })
})
