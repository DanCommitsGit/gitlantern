export interface IgnoreLine {
    // The line to add to .gitignore.
    line: string
    // What the line ignores, in words.
    description: string
}

// Escapes the characters .gitignore reads as a pattern, and a last space, which git would drop.
function literalPattern(text: string): string {
    return text.replace(/[\\*?[]/g, '\\$&').replace(/ $/, '\\ ')
}

/**
 * The lines that ignore an untracked file at `path`, relative to the repository's top folder with forward slashes:
 * the file itself, every file with its extension unless it has none, and its folder unless it is at the top.
 */
export function ignoreLinesOf(path: string): IgnoreLine[] {
    const slash = path.lastIndexOf('/')
    const name = path.slice(slash + 1)
    const dot = name.lastIndexOf('.')
    const lines: IgnoreLine[] = [{ line: `/${literalPattern(path)}`, description: 'This file' }]
    if (dot > 0 && dot < name.length - 1) {
        const extension = name.slice(dot + 1)
        lines.push({ line: `*.${literalPattern(extension)}`, description: `All .${extension} files` })
    }
    if (slash > 0) {
        lines.push({ line: `/${literalPattern(path.slice(0, slash))}/`, description: 'This folder' })
    }
    return lines
}

/** Whether `line` is one line of text that can go in .gitignore. */
export function isIgnoreLine(line: string): boolean {
    return line.trim() !== '' && !/[\r\n]/.test(line)
}
