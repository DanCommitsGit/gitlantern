/** Cuts `text` to `maxLength` characters, marking the cut with an ellipsis. */
export function shortenForLog(text: string, maxLength: number): string {
    return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text
}

/** Hides the user name and password or token written into a URL, such as https://name:token@example.com. */
export function withoutUrlCredentials(text: string): string {
    return text.replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, '$1***@')
}
