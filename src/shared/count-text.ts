/** A count with its noun, such as "1 file" or "3 files". */
export function countOf(count: number, noun: string): string {
    return `${count} ${noun}${count === 1 ? '' : 's'}`
}

/** The path when there is one, or how many files there are, such as "notes.txt" or "3 files". */
export function pathsText(paths: readonly string[]): string {
    return paths.length === 1 ? paths[0] : countOf(paths.length, 'file')
}
