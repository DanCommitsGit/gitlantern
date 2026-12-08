/** Cuts `text` to `maxLength` characters, marking the cut with an ellipsis. */
export function shortenForLog(text: string, maxLength: number): string {
    return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text
}
