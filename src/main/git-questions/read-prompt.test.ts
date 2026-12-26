import { describe, expect, it } from 'vitest'
import { readPrompt } from './read-prompt'

// The texts git's credential.c and OpenSSH's sshconnect.c and sshconnect2.c print.
const NEW_SERVER_QUESTION = [
    "The authenticity of host 'github.com (140.82.112.3)' can't be established.",
    'ED25519 key fingerprint is SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU.',
    'This key is not known by any other names.',
    'Are you sure you want to continue connecting (yes/no/[fingerprint])? '
].join('\n')

describe('readPrompt', () => {
    it('reads the username and password questions of a sign-in', () => {
        expect(readPrompt("Username for 'https://github.com': ", '')).toEqual({
            kind: 'sign-in',
            asksFor: 'username',
            address: 'https://github.com',
            username: null
        })
        expect(readPrompt("Password for 'http://me%40example.com@127.0.0.1:3000': ", '')).toEqual({
            kind: 'sign-in',
            asksFor: 'password',
            address: 'http://127.0.0.1:3000',
            username: 'me@example.com'
        })
    })

    it('reads a username that is not percent-encoded', () => {
        expect(readPrompt("Password for 'https://me@example.com@host/a@b.git': ", '')).toMatchObject({
            address: 'https://host/a@b.git',
            username: 'me@example.com'
        })
    })

    it.each([
        ['https://ex%C3%A4mple.invalid', 'https://exämple.invalid'],
        ['https://exämple.invalid', 'https://exämple.invalid'],
        ['https://github.com%2F.ex%C3%A4mple.invalid', 'https://github.com%2F.exämple.invalid']
    ])('reads the address in %s as %s', (asked, address) => {
        expect(readPrompt(`Username for '${asked}': `, '')).toMatchObject({ address })
    })

    it("reads ssh's password questions", () => {
        const password = { kind: 'server-password', user: 'git', host: 'example.com' }
        expect(readPrompt("git@example.com's password: ", '')).toEqual(password)
        expect(readPrompt('(git@example.com) Password: ', '')).toEqual(password)
    })

    it('reads a passphrase question', () => {
        expect(readPrompt("Enter passphrase for key '/c/Users/José/.ssh/id_ed25519': ", '')).toEqual({
            kind: 'passphrase',
            keyPath: '/c/Users/José/.ssh/id_ed25519'
        })
    })

    it('reads a new server question, with either line end', () => {
        const expected = {
            kind: 'new-server',
            host: 'github.com',
            keyType: 'ED25519',
            fingerprint: 'SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU'
        }
        expect(readPrompt(NEW_SERVER_QUESTION, '')).toEqual(expected)
        expect(readPrompt(NEW_SERVER_QUESTION.replace(/\n/g, '\r\n'), '')).toEqual(expected)
    })

    it('reads a new server question with a colon after "is" and a port', () => {
        const question = [
            "The authenticity of host '[example.com]:2222 ([203.0.113.5]:2222)' can't be established.",
            'RSA key fingerprint is: SHA256:abc123'
        ].join('\n')

        expect(readPrompt(question, '')).toEqual({
            kind: 'new-server',
            host: '[example.com]:2222',
            keyType: 'RSA',
            fingerprint: 'SHA256:abc123'
        })
    })

    it('reads a security key waiting for a touch', () => {
        const text = 'Confirm user presence for key ED25519-SK SHA256:abc'
        expect(readPrompt(text, 'none')).toEqual({ kind: 'touch-key', text })
    })

    it("keeps git's own words for anything else", () => {
        expect(readPrompt("Password for 'cert:///c/client.pem': ", '')).toEqual({
            kind: 'other',
            text: "Password for 'cert:///c/client.pem':"
        })
    })
})
