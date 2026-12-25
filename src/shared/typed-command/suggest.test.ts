import { describe, expect, it } from 'vitest'
import { quoteWord } from './quote-word'
import { splitWords } from './split-words'
import { suggest, type SuggestRequest } from './suggest'
import type { CommandFlags, SuggestionNames } from './suggestion-types'

const names: SuggestionNames = {
    branches: ['main', 'fix/login', 'feature/filters'],
    remoteBranches: ['origin/main', 'origin/review'],
    tags: ['v1.0'],
    remotes: ['origin', 'fork'],
    stashes: [{ name: 'stash@{0}', message: 'Half done' }],
    unstaged: [
        { path: 'changed.txt', status: 'M' },
        { path: 'new file.txt', status: '?' }
    ],
    staged: [{ path: 'staged.txt', status: 'M' }]
}

function flagsOf(command: string, subcommand: string | null): CommandFlags {
    const flag = (name: string, description = '', sameAs: string[] = []): CommandFlags['flags'][number] => ({
        name,
        description,
        sameAs
    })
    if (command === 'push') {
        return {
            subcommands: [],
            flags: [flag('--force', 'Docs text', ['-f']), flag('--repo=', 'The repository')]
        }
    }
    if (command === 'commit') return { subcommands: [], flags: [flag('--message=', '', ['-m'])] }
    if (command === 'stash' && subcommand === null) {
        return { subcommands: ['push', 'pop', 'create'], flags: [] }
    }
    return { subcommands: [], flags: [] }
}

const commands = [
    { name: 'annotate', description: 'Annotate', isAlias: false },
    { name: 'pull', description: 'Docs pull', isAlias: false },
    { name: 'push', description: 'Docs push', isAlias: false },
    { name: 'pp', description: 'pull --prune', isAlias: true },
    { name: 'status', description: 'Docs status', isAlias: false }
]

/** `|` in `line` marks the cursor, which is at the end without one. */
function request(line: string, overrides: Partial<SuggestRequest> = {}): SuggestRequest {
    const cursor = line.includes('|>') ? line.indexOf('|>') : line.length
    return {
        text: line.replace('|>', ''),
        cursor,
        commands,
        flagsOf,
        names,
        recentCommands: [],
        platform: 'linux',
        ...overrides
    }
}

function texts(line: string, overrides: Partial<SuggestRequest> = {}): string[] {
    return suggest(request(line, overrides)).items.map((item) => item.text)
}

describe('suggest', () => {
    it.each([
        ['git pu', ['pull', 'push']],
        ['git p', ['pull', 'push', 'pp']],
        ['git ush', ['push']],
        ['git -C folder pus', ['push']],
        ['git -C pu', []],
        ['git --no-p', []],
        ['gi', []],
        ['git', []],
        ['npm pu', []],
        ['git log | gr', []],
        ['git log | ', []],
        ['git log | git pus', ['push']],
        ['git fetch && git pus', ['push']],
        ['git log > pu', []],
        ['git log # pu', []],
        ['git switch $(git br', []],
        ['git switch zzz', []],
        ['git switch fi', ['fix/login', 'feature/filters']],
        ['git switch ', ['main', 'fix/login', 'feature/filters', 'review']],
        ['git switch --detach v', ['v1.0', 'origin/review']],
        ['git switch -c ma', []],
        ['git switch -c new ma', ['main']],
        ['git commit -m ', []],
        ['git commit -am ', []],
        ['git checkout v', ['v1.0', 'review', 'origin/review']],
        ['git rebase --onto v1', ['v1.0']],
        ['git log -- ', ['changed.txt', 'staged.txt']],
        ['git checkout -- cha', ['changed.txt']],
        ['git restore new', []],
        ['git rm new', []],
        ['git branch -d ', ['main', 'fix/login', 'feature/filters']],
        ['git branch ', []],
        ['git push ', ['origin', 'fork']],
        ['git push origin fix', ['fix/login']],
        ['git pull origin ', ['main', 'review']],
        ['git remote remove ', ['origin', 'fork']],
        ['git remote add ', []],
        ['git tag -d ', ['v1.0']],
        ['git stash pop ', ['stash@{0}']],
        ['git stash branch ', []],
        ['git stash branch new ', ['stash@{0}']],
        ['git stash cr', ['create']],
        ['git add ', ['changed.txt', 'new file.txt']],
        ['git add changed.txt ', ['new file.txt']],
        ['git restore ', ['changed.txt', 'staged.txt']],
        ['git restore --staged ', ['staged.txt']],
        ['git commit -- sta', ['staged.txt']],
        ['git stash push -- sta', ['staged.txt']],
        ['git commit ', []],
        ['git pp ', []],
        ['git log --decorate=', ['--decorate=short', '--decorate=full', '--decorate=auto', '--decorate=no']],
        ['git log --decorate=f', ['--decorate=full']],
        ['git log --author=', []],
        ['git push --zzz', []]
    ])('suggests for %j', (line, expected) => {
        expect(texts(line)).toEqual(expected)
    })

    it('lists flags that start with the word first, the common ones first with their own descriptions', () => {
        const { items } = suggest(request('git push --f'))

        expect(items.slice(0, 3).map((item) => item.text)).toEqual([
            '--force-with-lease',
            '--force',
            '--follow-tags'
        ])
        expect(items[0].description).toBe('Force push only if nobody else has pushed')
        expect(items[0].insertText).toBe('--force-with-lease ')
        expect(texts('git push --rep')).toEqual(['--repo='])
        expect(suggest(request('git push --rep')).items[0]).toMatchObject({
            description: 'The repository',
            insertText: '--repo='
        })
    })

    it('leaves out flags that are on the line, under either spelling, unless they repeat', () => {
        expect(texts('git push -f --forc')).not.toContain('--force')
        expect(texts('git push --tags --ta')).not.toContain('--tags')
        expect(texts('git push --ta|> --tags')).not.toContain('--tags')
        expect(texts('git commit -m one -')).toContain('-m')
        expect(texts('git commit --amend --am')).not.toContain('--amend')
    })

    it('offers subcommands, and the flags of stash push for git stash', () => {
        expect(texts('git stash ')).toContain('pop')
        expect(texts('git stash --inc')).toEqual(['--include-untracked'])
        expect(texts('git stash push --inc')).toEqual(['--include-untracked'])
    })

    it('offers recent commands and then everyday commands when nothing is typed', () => {
        const recentCommands = ['git push -u origin x', 'ls', 'git log', 'git a', 'git b', 'git c', 'git d']
        const items = suggest(request('git ', { recentCommands })).items

        expect(items.slice(0, 6).map((item) => [item.kind, item.insertText])).toEqual([
            ['recent', 'push -u origin x'],
            ['recent', 'log'],
            ['recent', 'a'],
            ['recent', 'b'],
            ['recent', 'c'],
            ['command', 'pull ']
        ])
        expect(items.map((item) => item.text)).not.toContain('annotate')
        expect(texts('git pus', { recentCommands })).toEqual(['push'])
    })

    it('replaces the whole word around the cursor', () => {
        expect(suggest(request('git sw|>itc main'))).toMatchObject({ replaceStart: 4, replaceEnd: 9 })
        expect(suggest(request('git switch "my br'))).toMatchObject({ replaceStart: 11, replaceEnd: 17 })
        expect(suggest(request('git switch '))).toMatchObject({ replaceStart: 11, replaceEnd: 11 })
    })

    it('offers the short name of a branch that only one remote has to switch and checkout', () => {
        const remoteNames = {
            ...names,
            remoteBranches: ['origin/main', 'origin/fix', 'origin/both', 'fork/both', 'my/fork/deep/er'],
            remotes: ['origin', 'fork', 'my/fork']
        }
        const at = (line: string): string[] => texts(line, { names: remoteNames })
        const local = names.branches

        expect(at('git switch ')).toEqual([...local, 'fix', 'deep/er'])
        expect(at('git checkout ').slice(0, 6)).toEqual([...local, 'fix', 'deep/er', 'origin/main'])
        expect(at('git switch --detach o')).not.toContain('fix')
        expect(at('git switch -c new ')).not.toContain('fix')
        expect(at('git checkout --detach ')).not.toContain('fix')
        expect(at('git checkout main ')).not.toContain('fix')
        expect(suggest(request('git switch fix', { names: remoteNames })).items.at(-1)).toMatchObject({
            text: 'fix',
            description: 'Creates a local branch from origin/fix'
        })
    })

    it('describes aliases by what they run and stashes by their messages', () => {
        expect(suggest(request('git pp')).items[0]).toMatchObject({
            kind: 'alias',
            description: 'pull --prune'
        })
        expect(suggest(request('git stash drop ')).items[0].description).toBe('Half done')
    })

    it('quotes names and ends them with a space', () => {
        expect(suggest(request('git add new')).items[0].insertText).toBe('"new file.txt" ')
        const unstaged = [{ path: '-n', status: '?' as const }]
        expect(suggest(request('git add ', { names: { ...names, unstaged } })).items[0].insertText).toBe(
            './-n '
        )
    })

    it('returns at most 50 items, quickly with many branches', () => {
        const branches = Array.from(
            { length: 800 },
            (_, i) => `feature/a-rather-long-branch-name-number-${i}`
        )
        const start = performance.now()
        const { items } = suggest(request('git switch numb', { names: { ...names, branches } }))

        expect(performance.now() - start).toBeLessThan(20)
        expect(items).toHaveLength(50)
    })
})

describe('quoteWord', () => {
    const awkward = [
        'plain',
        'fix/café',
        'new file.txt',
        'a$HOME',
        'a$(touch x)',
        'a`id`b',
        'say "hi"',
        "it's",
        'a;b&c|d',
        '#1',
        '~home',
        '(x)',
        '{a,b}',
        'x'.repeat(300)
    ]

    it.each(['linux', 'win32'])('gives git the name itself on %s', (platform) => {
        for (const name of awkward) {
            const { words } = splitWords(quoteWord(name, { platform }), { platform })

            expect(words.map((word) => [word.value, word.hasExpansion, word.isOperator])).toEqual([
                [name, false, false]
            ])
        }
    })

    it('escapes a backslash where the shell reads it as one', () => {
        const { words } = splitWords(quoteWord('a\\b', { platform: 'linux' }), { platform: 'linux' })

        expect(words[0].value).toBe('a\\b')
    })
})
