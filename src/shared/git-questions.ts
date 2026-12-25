/** A question git or ssh asks while it contacts a remote. */
export type GitQuestionDetails =
    // `address` is the remote's URL without the username, such as https://github.com.
    | { kind: 'sign-in'; address: string; username: string | null }
    | { kind: 'server-password'; user: string; host: string }
    | { kind: 'passphrase'; keyPath: string }
    | { kind: 'new-server'; host: string; keyType: string; fingerprint: string }
    // ssh waits for a security key to be touched, and there is nothing to type.
    | { kind: 'touch-key'; text: string }
    // `text` is git's or ssh's own question.
    | { kind: 'other'; text: string }

export type NewGitQuestion = GitQuestionDetails & {
    // The last answer to this question was wrong.
    isRetry: boolean
}

export type GitQuestion = NewGitQuestion & { id: number }

export interface GitQuestionAnswer {
    // Empty unless the question is a sign-in.
    username: string
    // The password, passphrase or typed answer. Empty when the question has no field.
    secret: string
}

/** The server a sign-in address names: the host and any port, with the scheme unless it is https. */
export function serverNameOf(address: string): string {
    const parts = /^([a-z][a-z0-9+.-]*):\/\/([^/]*)/i.exec(address)
    if (parts === null) return address
    const [, scheme, host] = parts
    return scheme.toLowerCase() === 'https' ? host : `${scheme}://${host}`
}
