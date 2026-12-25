import { describe, expect, it } from 'vitest'
import { lineEffect, type LineContext } from '../../shared/typed-command/line-effect'
import { typedUndoScope } from './undo-scope'

const CONTEXT: LineContext = {
    platform: 'linux',
    aliases: new Map(),
    gitCommandNames: new Set(),
    situation: {
        operation: null,
        hasConflicts: false,
        isBisecting: false,
        hasUncommittedChanges: true,
        currentBranch: 'main',
        pushRemote: 'origin'
    }
}

function scopeOf(text: string, context = CONTEXT): ReturnType<typeof typedUndoScope> {
    return typedUndoScope(lineEffect(text, context)!, text, ['new.txt'])
}

describe('typedUndoScope', () => {
    it('reads everything Undo covers', () => {
        expect(scopeOf('git reset --hard')).toEqual({
            label: 'git reset --hard',
            scope: {
                branches: true,
                tags: true,
                stashes: true,
                index: true,
                remoteSettings: true,
                files: { allTracked: true, paths: ['new.txt'] }
            }
        })
    })

    it.each(['git pull', 'git fetch && git merge', 'git remote update'])('leaves tags out for %s', (text) => {
        expect(scopeOf(text)?.scope.tags).toBe(false)
    })

    it('reads the files a redirect writes inside the repository', () => {
        const paths = scopeOf('git show > a.txt > ../b > /tmp/c > $D')?.scope.files?.paths

        expect(paths).toEqual(['new.txt', 'a.txt'])
    })

    it('shortens the label to 40 characters and hides passwords', () => {
        expect(scopeOf('git commit -m "A message that goes on and on and on"')?.label).toBe(
            'git commit -m "A message that goes on a…'
        )
        expect(scopeOf('git pull https://ada:secret@example.com/x')?.label).toBe(
            'git pull https://***@example.com/x'
        )
        expect(scopeOf('git -c http.extraHeader=secret fetch')?.label).toBe('git -c http.extraHeader=***')
    })

    it('is null for a line that only reads', () => {
        expect(scopeOf('git log')).toBeNull()
    })

    it('is null while Undo covers nothing', () => {
        const context = { ...CONTEXT, situation: { ...CONTEXT.situation, isBisecting: true } }

        expect(scopeOf('git commit', context)).toBeNull()
    })
})
