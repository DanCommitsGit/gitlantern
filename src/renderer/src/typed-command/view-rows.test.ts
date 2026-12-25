import { describe, expect, it } from 'vitest'
import { commandView, type CommandView } from '../../../shared/typed-command/command-view'
import { readTypedCommand } from '../../../shared/typed-command/read-typed-command'
import { typedLogOf } from '../typed-log-request'
import { selectionOfView } from './changes-view'
import { tabSuggestion, typedGroups } from './typed-groups'
import { isSameAsView, viewRowLabel } from './view-rows'

function viewOf(text: string): CommandView {
    const typed = readTypedCommand(text, { platform: 'linux' })
    if (typed.kind !== 'git') throw new Error(`Not a git command: ${text}`)
    return commandView(typed)!
}

describe('viewRowLabel', () => {
    it.each([
        ['git log', 'Open History, this branch'],
        ['git log --all', 'Open History, all branches'],
        ['git log --first-parent', 'Open History, first parent'],
        ['git log --author=Ada', 'Show these commits in History'],
        ['git log -- app.txt', 'Open the history of app.txt'],
        ['git blame app.txt', 'Open Blame for app.txt'],
        ['git status', 'Open Changes'],
        ['git diff --staged', 'Open Changes, staged files'],
        ['git reflog', 'Open Reflog'],
        ['git show 1a2b3c4d5e6f', 'Show commit 1a2b3c4'],
        ['git clone https://example.com/a.git', 'Open Clone']
    ])('names the view of %s', (text, label) => {
        expect(viewRowLabel(viewOf(text))).toBe(label)
    })
})

describe('the rows of a line with a view', () => {
    const run = { line: 'git log', disabledReason: null, isChecking: false }
    const rest = { buttons: [], suggestions: [] }

    it('lists the view above Run, with the Enter hint on the view only', () => {
        const [group] = typedGroups({ ...rest, run, view: viewOf('git log') })
        expect(group.items.map((row) => row.id)).toEqual(['typed-view', 'typed-run'])
        expect(group.items[1].typedLine).toMatchObject({ hasEnterHint: false })
    })

    it('keeps the Enter hint on Run without a view', () => {
        const [group] = typedGroups({ ...rest, run, view: null })
        expect(group.items[0].typedLine).toMatchObject({ kind: 'run', hasEnterHint: true })
    })

    it('fills the first suggestion on Tab while the view row is highlighted', () => {
        const suggestion = {
            kind: 'flag' as const,
            text: '--all',
            insertText: '--all ',
            description: ''
        }
        const groups = typedGroups({ ...rest, run, view: viewOf('git log'), suggestions: [suggestion] })
        expect(tabSuggestion(groups, groups[0].items[0])).toBe(suggestion)
    })

    it('leaves out the button that does what the view does', () => {
        expect(isSameAsView(viewOf('git log'), 'command:showHistory')).toBe(true)
        expect(isSameAsView(viewOf('git show v1'), 'show-tag:v1')).toBe(true)
        expect(isSameAsView(viewOf('git log'), 'compare:fix')).toBe(false)
    })
})

describe('the file Changes selects', () => {
    const change = (path: string): object => ({ path, status: 'M' as const })
    const status = { unstaged: [change('a')], staged: [change('b')] } as never

    it.each([
        ['git status', { path: 'a', staged: false }],
        ['git diff --staged', { path: 'b', staged: true }],
        ['git diff -- c', { path: 'c', staged: false }]
    ])('is right for %s', (text, selection) => {
        const view = viewOf(text)
        expect(view.kind === 'changes' && selectionOfView(view, status)).toEqual(selection)
    })
})

it('shows the graph of typed commits only when the command asks', () => {
    const shown = (text: string): boolean => {
        const view = viewOf(text)
        return view.kind === 'commits' && typedLogOf(view, text).query.showsGraph
    }
    expect([shown('git log --graph -3'), shown('git log -3')]).toEqual([true, false])
})
