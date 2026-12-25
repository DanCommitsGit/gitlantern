import { describe, expect, it } from 'vitest'
import { undoneMessage } from './undo-message'

describe('undoneMessage', () => {
    const options = { platform: 'win32' } as const

    it('starts an action with a capital', () => {
        expect(undoneMessage('commit', 'undo', options)).toBe('Commit undone')
    })

    it.each(['git reset --hard HEAD~1', 'GIT stash'])('keeps the spelling of %s', (label) => {
        expect(undoneMessage(label, 'redo', options)).toBe(`${label} redone`)
    })
})
