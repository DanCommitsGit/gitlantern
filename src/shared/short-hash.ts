const SHORT_HASH_LENGTH = 7

/** The first characters of a commit hash, as git shows them by default. */
export function shortHashOf(hash: string): string {
    return hash.slice(0, SHORT_HASH_LENGTH)
}
