import { describe, expect, it } from 'vitest'
import { hunkActionLabel, hunkActionPreview } from './hunk-action-text'

describe('hunkActionLabel', () => {
    it('names a hunk or counts lines, and asks first before a restore', () => {
        expect(hunkActionLabel('stage', null)).toBe('Stage hunk')
        expect(hunkActionLabel('unstage', 1)).toBe('Unstage 1 line')
        expect(hunkActionLabel('restore', 3)).toBe('Restore 3 lines…')
    })
})

describe('hunkActionPreview', () => {
    it('shows the command as typed and as it runs with the patch on stdin', () => {
        expect(hunkActionPreview('restore', 2)).toEqual({
            typedCommand: 'git apply -R',
            ranCommand: 'git apply -R --whitespace=nowarn -',
            explanation: 'Throws away the unstaged changes in these lines'
        })
        expect(hunkActionPreview('stage', null).explanation).toBe('Puts this hunk in the next commit')
    })
})
