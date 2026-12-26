import type { GitQuestionDetails } from '../../shared/git-questions'

/** A question read from a prompt. git asks for a sign-in's username and password one at a time. */
export type ReadPrompt =
    | Exclude<GitQuestionDetails, { kind: 'sign-in' | 'edit-file' }>
    | (Extract<GitQuestionDetails, { kind: 'sign-in' }> & { asksFor: 'username' | 'password' })

// Newer versions of git percent-encode the username in prompts, and older ones leave an "@" in it as it is.
function decoded(text: string): string {
    try {
        return decodeURIComponent(text)
    } catch {
        return text
    }
}

// Newer versions of git also percent-encode letters outside ASCII in the address. An encoded ASCII character stays as it
// is, because decoding "%2F" would change which part of the address reads as the server.
function withLettersDecoded(address: string): string {
    return address.replace(/(?:%[89a-f][0-9a-f])+/gi, decoded)
}

function readSignIn(text: string): ReadPrompt | null {
    const match = /^(Username|Password) for '(https?:\/\/)(?:([^/]*)@)?([^/@]*(?:\/.*)?)': ?$/i.exec(text)
    if (match === null) return null
    const [, asked, scheme, username, rest] = match
    return {
        kind: 'sign-in',
        asksFor: asked.toLowerCase() === 'username' ? 'username' : 'password',
        address: withLettersDecoded(`${scheme}${rest}`),
        username: username === undefined ? null : decoded(username)
    }
}

function readNewServer(text: string): ReadPrompt | null {
    const host = /^The authenticity of host '(.+?) \(.*\)' can't be established/.exec(text)?.[1]
    // Released versions of OpenSSH write "fingerprint is SHA256:….", and its development branch "fingerprint is: SHA256:…".
    const key = /^(\S+) key fingerprint is:? (\S+?)\.?$/m.exec(text)
    if (host === undefined || key === null) return null
    return { kind: 'new-server', host, keyType: key[1], fingerprint: key[2] }
}

/** Reads the text git or ssh gives an askpass program. `promptKind` is SSH_ASKPASS_PROMPT, empty when unset. */
export function readPrompt(prompt: string, promptKind: string): ReadPrompt {
    const text = prompt.replace(/\r\n/g, '\n').trimEnd()
    if (promptKind === 'none') return { kind: 'touch-key', text }

    const passphrase = /^Enter passphrase for key '(.+)': ?$/.exec(text)
    if (passphrase !== null) return { kind: 'passphrase', keyPath: passphrase[1] }

    const password =
        /^(.+)@([^@\s]+)'s password: ?$/.exec(text) ?? /^\((.+)@([^@\s]+)\) Password: ?$/.exec(text)
    if (password !== null) return { kind: 'server-password', user: password[1], host: password[2] }

    return readSignIn(text) ?? readNewServer(text) ?? { kind: 'other', text }
}
