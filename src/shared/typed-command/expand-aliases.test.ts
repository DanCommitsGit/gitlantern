import { describe, expect, it } from 'vitest'
import { expandAliases } from './expand-aliases'
import { readGitCommand } from './read-git-command'

const ALIASES = new Map([
    ['pf', 'push --force'],
    ['pff', 'pf --quiet'],
    ['push', 'reset --hard'],
    ['loop', 'back'],
    ['back', 'loop -x'],
    ['run', '!npm test'],
    ['quiet', '-c core.pager=cat log --format="%h %s"']
])
const GIT_COMMANDS = new Set(['push', 'log', 'reset'])

function expand(...words: string[]): ReturnType<typeof expandAliases> {
    return expandAliases(readGitCommand(words), ALIASES, GIT_COMMANDS)
}

describe('expandAliases', () => {
    it('follows aliases of aliases and keeps the typed words', () => {
        expect(expand('-C', 'x', 'PFF', 'origin')).toEqual({
            options: ['-C', 'x'],
            subcommand: 'push',
            subcommandArguments: ['--force', '--quiet', 'origin'],
            isShellAlias: false
        })
    })

    it("keeps an alias's quoted words together and its git options", () => {
        expect(expand('quiet')).toMatchObject({
            options: ['-c', 'core.pager=cat'],
            subcommandArguments: ['--format=%h %s']
        })
    })

    it('ignores an alias named like a git command', () => {
        expect(expand('push')).toMatchObject({ subcommand: 'push', subcommandArguments: [] })
    })

    it('stops at a loop', () => {
        expect(expand('loop')).toMatchObject({ subcommand: 'loop', subcommandArguments: ['-x'] })
    })

    it('marks an alias that a shell runs', () => {
        expect(expand('run')).toMatchObject({ subcommand: 'run', isShellAlias: true })
    })
})
