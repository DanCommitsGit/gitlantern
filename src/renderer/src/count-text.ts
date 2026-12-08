/** A count with its noun, such as "1 file" or "3 files". */
export function countOf(count: number, noun: string): string {
    return `${count} ${noun}${count === 1 ? '' : 's'}`
}
