import { describe, expect, it } from 'vitest'
import { commandView, type CommandView } from './command-view'
import { readTypedCommand } from './read-typed-command'

function view(text: string): CommandView | null {
    const typed = readTypedCommand(text, { platform: 'linux' })
    if (typed.kind === 'problem') throw new Error(typed.problem)
    return commandView(typed)
}

function commits(
    listArguments: string[],
    limit: number | null = null,
    graph: 'shown' | 'hidden' | null = null
): CommandView {
    return { kind: 'commits', listArguments, limit, graph }
}

describe('commandView', () => {
    it.each<[string, CommandView]>([
        ['git log', { kind: 'history', scope: 'this-branch' }],
        ['git --no-pager log --all', { kind: 'history', scope: 'all-branches' }],
        ['git -P log --first-parent', { kind: 'history', scope: 'first-parent' }],
        [
            'git log --oneline --decorate=full --abbrev-commit --no-abbrev-commit --color=never --no-color',
            { kind: 'history', scope: 'this-branch' }
        ],
        ['git log --oneline --graph --all', commits(['--all'], null, 'shown')],
        ['git log --no-graph', commits([], null, 'hidden')],
        ['git log --graph --no-graph', commits([], null, 'hidden')],
        ['git log -3', commits([], 3)],
        ['git log -n 3', commits([], 3)],
        ['git log -n3', commits([], 3)],
        ['git log --max-count=3', commits([], 3)],
        ['git log --max-count 3', commits([], 3)],
        ['git log --graph -5 main..fix', commits(['main..fix'], 5, 'shown')],
        ['git log --grep --author', commits(['--grep', '--author'])],
        ['git log --branches main -S word', commits(['--branches', 'main', '-S', 'word'])],
        ['git log app.txt', commits(['app.txt'])],
        ['git log -- app.txt', { kind: 'file-history', path: 'app.txt' }],
        ['git log --follow -- app.txt', { kind: 'file-history', path: 'app.txt' }],
        ['git log -2 -- app.txt', commits(['--', 'app.txt'], 2)],
        ['git log -- a b', commits(['--', 'a', 'b'])],
        ["git log -- '*.txt'", commits(['--', '*.txt'])],
        ['git blame app.txt', { kind: 'blame', path: 'app.txt' }],
        ['git status', { kind: 'changes', list: null, path: null }],
        ['git status -sb --long --short --branch', { kind: 'changes', list: null, path: null }],
        ['git diff', { kind: 'changes', list: 'unstaged', path: null }],
        ['git diff --staged', { kind: 'changes', list: 'staged', path: null }],
        ['git diff --cached -- app.txt', { kind: 'changes', list: 'staged', path: 'app.txt' }],
        ['git diff -- app.txt', { kind: 'changes', list: 'unstaged', path: 'app.txt' }],
        ['git reflog', { kind: 'reflog' }],
        ['git reflog show', { kind: 'reflog' }],
        ['git reflog HEAD', { kind: 'reflog' }],
        ['git show', { kind: 'commit', revision: 'HEAD' }],
        ['git show HEAD~2', { kind: 'commit', revision: 'HEAD~2' }],
        ['git clone https://example.com/a.git', { kind: 'clone', url: 'https://example.com/a.git' }]
    ])('opens a view for %s', (text, expected) => {
        expect(view(text)).toEqual(expected)
    })

    it.each([
        'git',
        'git commit',
        'git -C folder log',
        'git log | head -5',
        'git status && git log',
        'git log --stat',
        'git log -p',
        'git log --reverse',
        'git log --format=%H',
        'git log --auth=Dan',
        'git log --no-merg',
        'git log --all=1',
        'git log --color=true',
        'git log --author',
        'git log --min-parents 2',
        'git log -n',
        'git log -n x',
        'git log --max-count=-1',
        'git log --follow',
        'git log --follow -- a b',
        'git log --graph --author=Dan',
        'git log --graph -- app.txt',
        'git log --graph --skip=1',
        'git blame -w app.txt',
        'git blame HEAD app.txt',
        'git status -v',
        'git status app.txt',
        'git diff -w',
        'git diff --stat',
        'git diff HEAD',
        'git diff a..b',
        'git diff app.txt',
        'git diff -- a b',
        'git diff -- .',
        'git reflog expire',
        'git reflog "show HEAD"',
        'git log --graph --follow app.txt',
        'git show HEAD:app.txt',
        'git show --stat',
        'git show a b',
        'git show a..b',
        'git show HEAD^!',
        'git show HEAD^{tree}',
        'git clone url folder',
        'git clone --depth=1 url'
    ])('opens no view for %s', (text) => {
        expect(view(text)).toBeNull()
    })
})
