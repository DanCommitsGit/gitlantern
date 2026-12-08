import { describe, expect, it } from 'vitest'
import { errorMessage } from './error-message'

describe('errorMessage', () => {
    it("leaves out Electron's prefix for an error from the main process", () => {
        const error = new Error(
            "Error invoking remote method 'repository:open-file': Error: Couldn't open a.md"
        )
        expect(errorMessage(error)).toBe("Couldn't open a.md")
        expect(
            errorMessage(new Error("Error invoking remote method 'x': TypeError: Expected a string"))
        ).toBe('Expected a string')
    })

    it('keeps other messages as they are', () => {
        expect(errorMessage(new Error('Something failed'))).toBe('Something failed')
        expect(errorMessage('text')).toBe('text')
    })
})
