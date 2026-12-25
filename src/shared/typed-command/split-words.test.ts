import { describe, expect, it } from 'vitest'
import { needsShell, splitWords } from './split-words'

const posix = { platform: 'linux' }
const windows = { platform: 'win32' }

function values(text: string, options = posix): string[] {
    return splitWords(text, options).words.map((word) => word.value)
}

describe('splitWords', () => {
    it.each([
        ['git commit -m "Fix the "', ['git', 'commit', '-m', 'Fix the ']],
        ['git commit -m "a && b"', ['git', 'commit', '-m', 'a && b']],
        ['git log --author="Dan C"', ['git', 'log', '--author=Dan C']],
        ["git commit -m ''", ['git', 'commit', '-m', '']],
        ['git push&&npm publish', ['git', 'push', '&&', 'npm', 'publish']],
        ['git status # check | "', ['git', 'status']],
        ['git show abc#1 "#12"', ['git', 'show', 'abc#1', '#12']],
        ['git log # a\ngit status', ['git', 'log', '\n', 'git', 'status']],
        ['git log `git status # b` c', ['git', 'log', '`git status # b`', 'c']],
        ['git checkout $(git branch | head -1)', ['git', 'checkout', '$(git branch | head -1)']]
    ])('splits %s', (text, expected) => {
        expect(values(text)).toEqual(expected)
    })

    it.each([
        ['git add src\\app.txt', posix, 'srcapp.txt'],
        ['git add src\\app.txt', windows, 'src\\app.txt'],
        ['git add a\\ b', posix, 'a b'],
        ['git add "C:\\new folder"', windows, 'C:\\new folder'],
        ['git add "a\\\\b"', posix, 'a\\b'],
        ['git add "a\\\\b"', windows, 'a\\\\b'],
        ['git add "a\\"b"', windows, 'a"b'],
        ["git add 'a\\b'", posix, 'a\\b'],
        ["git commit -m 'it'\\''s fixed'", windows, "it's fixed"],
        ["git add 'a'\\''b c'", windows, "a'b c"],
        ['git add \\"a', windows, '"a'],
        ["git add a\\\\'", windows, "a\\'"]
    ])('reads the last word of %s on %o', (text, options, expected) => {
        expect(values(text, options).at(-1)).toBe(expected)
    })

    it('keeps where each word is and whether it was quoted', () => {
        expect(splitWords('git add "a b"', posix).words[2]).toMatchObject({
            start: 8,
            end: 13,
            isQuoted: true
        })
    })

    it.each([
        ['git commit -m "Fix', true, false],
        ['git add "C:\\folder\\"', true, false],
        ['git commit -m "Fix ', true, false],
        ['git log ', false, true],
        ['git log', false, false],
        ['git add a\\ ', false, false]
    ])('reads how %s ends', (text, isQuoteUnfinished, endsWithSpace) => {
        expect(splitWords(text, posix)).toMatchObject({ isQuoteUnfinished, endsWithSpace })
    })
})

describe('needsShell', () => {
    it.each([
        'git log | head -5',
        'git diff > out.patch',
        'git add a; git commit',
        'git log &',
        'git add (a)',
        'git add < list',
        'git commit -m "Costs $5"',
        'git log `git merge-base a b`',
        'git status\ngit log',
        'git add ~/notes',
        'git -C ~ status'
    ])('is true for %s', (text) => {
        expect(needsShell(text, posix)).toBe(true)
    })

    it.each([
        'git show HEAD^{tree}',
        'git stash apply stash@{1}',
        'git log @{u} HEAD~2 main..fix :/text',
        'git add *.txt',
        'git log ! #1',
        'git commit -m "a && b"',
        "git commit -m 'Costs $5'",
        'git add \\| \\$a',
        'git add "~/a" a~1'
    ])('is false for %s', (text) => {
        expect(needsShell(text, posix)).toBe(false)
    })
})
