import { describe, expect, it } from 'vitest'
import { splitShellCommands } from './split-shell-commands'
import { scanLine } from './split-words'

function split(text: string): [string[], boolean] {
    const { commands, isUncertain } = splitShellCommands(scanLine(text, { platform: 'linux' }))
    return [commands.map((words) => words.map((word) => word.value).join(' ')), isUncertain]
}

describe('splitShellCommands', () => {
    it.each([
        ['a | b && c || d; e & f\ng', ['a', 'b', 'c', 'd', 'e', 'f', 'g']],
        ['git diff > out.patch', ['git diff']],
        ['git fetch 2>&1 &>log', ['git fetch']],
        ['git log -2>log', ['git log -2']],
        ['a "$(git log -1)" `git status`', ['a $(git log -1) `git status`', 'git log -1', 'git status']],
        ["a '$(git push)'", ['a $(git push)']],
        ['a "\\$(git push)"', ['a $(git push)']],
        ['a | xargs -n 1 git branch -D', ['a', 'xargs -n 1 git branch -D', 'git branch -D']]
    ])('splits %s', (text, commands) => {
        expect(split(text)).toEqual([commands, false])
    })

    it.each([
        'for b in a; do git push; done',
        '(cd x && git push)',
        'if true; then git push; fi',
        '{ git push; }',
        'git status && A=1 git push',
        'git status && sudo git push',
        'git status && cmd.exe /c "git push"',
        "git status && /bin/sh -c 'git push'",
        'git status && $GIT push',
        'cat <<EOF\ngit push\nEOF',
        'diff <(git show a) b',
        'git log $((1+1))',
        'git log $(git rev-parse HEAD',
        'a | xargs --unknown git push',
        'find . -exec git add {} \\;'
    ])('is uncertain about %s', (text) => {
        expect(split(text)[1]).toBe(true)
    })
})
