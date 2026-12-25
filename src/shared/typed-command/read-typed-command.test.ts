import { describe, expect, it } from 'vitest'
import { readTypedCommand } from './read-typed-command'

const posix = { platform: 'linux' }
const windows = { platform: 'win32' }

function read(text: string, options = posix): unknown {
    const typed = readTypedCommand(text, options)
    if (typed.kind === 'problem') return typed.problem
    return {
        needsShell: typed.needsShell,
        commands: typed.commands.map(({ subcommand, subcommandArguments }) => [
            subcommand,
            ...subcommandArguments
        ]),
        otherPrograms: typed.otherPrograms,
        isUncertain: typed.isUncertain
    }
}

function direct(command: string[]): object {
    return { needsShell: false, commands: [command], otherPrograms: [], isUncertain: false }
}

function shell(commands: string[][], otherPrograms: string[] = []): object {
    return { needsShell: true, commands, otherPrograms, isUncertain: false }
}

describe('readTypedCommand', () => {
    it.each([
        ['git commit -m "Fix the "', direct(['commit', '-m', 'Fix the '])],
        ['git commit -m "a && b"', direct(['commit', '-m', 'a && b'])],
        ['git log --author="Dan C"', direct(['log', '--author=Dan C'])],
        ['git log --oneline --graph --all', direct(['log', '--oneline', '--graph', '--all'])],
        ['git add src\\app.txt', direct(['add', 'srcapp.txt'])],
        ['git show HEAD^{tree}', direct(['show', 'HEAD^{tree}'])],
        ['git stash apply stash@{1}', direct(['stash', 'apply', 'stash@{1}'])],
        ['git log | head -5', shell([['log']], ['head'])],
        ['git diff > out.patch', shell([['diff']])],
        [
            'git branch | grep fix | xargs git branch -D',
            shell([['branch'], ['branch', '-D']], ['grep', 'xargs'])
        ],
        ['git push && npm publish', shell([['push']], ['npm'])],
        ['git commit -m "Costs $5"', shell([['commit', '-m', 'Costs $5']])],
        ['git commit -m "Fix <div> tags"', direct(['commit', '-m', 'Fix <div> tags'])],
        ['git apply <input.txt', shell([['apply']])]
    ])('reads %s', (text, expected) => {
        expect(read(text)).toEqual(expected)
    })

    it('keeps backslashes on Windows', () => {
        expect(read('git add src\\app.txt', windows)).toEqual(direct(['add', 'src\\app.txt']))
    })

    it.each(['git status', 'git.exe status', 'GIT status'])('takes %s as git on Windows', (text) => {
        expect(read(text, windows)).toEqual(direct(['status']))
    })

    it('reads git alone', () => {
        expect(read('git')).toEqual({
            needsShell: false,
            commands: [[null]],
            otherPrograms: [],
            isUncertain: false
        })
    })

    it.each([
        ['  ', 'empty'],
        ['npm test', 'not-git'],
        ['GIT status', 'not-git'],
        ['cd a && git push', 'not-git'],
        ['git commit -m "Fix', 'unfinished-quote'],
        ['git switch <branch>', 'placeholder'],
        ['git add <file name>', 'placeholder'],
        ['git commit -m "<message>"', 'placeholder']
    ])('finds the problem in %s', (text, problem) => {
        expect(read(text)).toBe(problem)
    })

    it.each([
        ['git status # check', ['status']],
        ['git status # a | b "c <name>', ['status']],
        ['git show abc#1', ['show', 'abc#1']],
        ['git log --grep "#12"', ['log', '--grep', '#12']]
    ])('reads comments as a terminal does in %s', (text, command) => {
        expect(read(text)).toEqual(direct(command))
    })

    it('drops a comment in a line that needs a shell', () => {
        expect(read('git log | head # <count>')).toEqual(shell([['log']], ['head']))
    })

    it('finds nothing to run in a comment', () => {
        expect(read('# git status')).toBe('empty')
    })

    it.each(['git status && $(echo git) push', 'git $COMMAND'])('is uncertain about %s', (text) => {
        expect(read(text)).toMatchObject({ isUncertain: true })
    })
})
