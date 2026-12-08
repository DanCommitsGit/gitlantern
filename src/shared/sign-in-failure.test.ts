import { describe, expect, it } from 'vitest'
import { isSignInFailure } from './sign-in-failure'

describe('isSignInFailure', () => {
    it.each([
        "fatal: could not read Username for 'https://github.com': terminal prompts disabled",
        "remote: Invalid username or token.\nfatal: Authentication failed for 'https://github.com/owner/repo.git/'",
        'git@github.com: Permission denied (publickey).\nfatal: Could not read from remote repository.',
        "fatal: unable to access 'https://example.com/repo.git/': The requested URL returned error: 403"
    ])('is true for %j', (output) => {
        expect(isSignInFailure(output)).toBe(true)
    })

    it.each([
        "fatal: unable to access 'https://127.0.0.1:9/never.git/': Failed to connect to 127.0.0.1 port 9",
        "fatal: 'origin' does not appear to be a git repository",
        "fatal: unable to access 'https://example.com/repo.git/': The requested URL returned error: 404"
    ])('is false for %j', (output) => {
        expect(isSignInFailure(output)).toBe(false)
    })
})
