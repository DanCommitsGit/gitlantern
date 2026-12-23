import { describe, expect, it } from 'vitest'
import { followPreparedMessage } from './use-commit-message'

const message = (summary: string): { summary: string; description: string } => ({ summary, description: '' })

describe('followPreparedMessage', () => {
    it("fills in git's new message over the one git prepared before", () => {
        const followed = followPreparedMessage(
            message('Parse'),
            message('Parse'),
            message('Parse and filter')
        )
        expect(followed).toEqual(message('Parse and filter'))
    })

    it('leaves an edited message', () => {
        const followed = followPreparedMessage(message('Mine'), message('Parse'), message('Parse and filter'))
        expect(followed).toEqual(message('Mine'))
    })

    it('leaves the form when git stops preparing a message', () => {
        expect(followPreparedMessage(message('Parse'), message('Parse'), null)).toEqual(message('Parse'))
    })
})
