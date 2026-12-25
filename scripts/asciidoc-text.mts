// Plain text from git's asciidoc documentation.

const CONDITIONAL = /^(ifdef|ifndef|endif)::([^[]*)\[(.*)\]\s*$/
const ATTRIBUTE = /^:(!?)([\w-]+)(!?):(\s|$)/

// `a,b` holds when either is set, and `a+b` when both are.
function isAnySet(names: string, attributes: Set<string>): boolean {
    return names.split(',').some((all) => all.split('+').every((name) => attributes.has(name)))
}

/**
 * The lines asciidoc would read with these attributes. Lines such as `:git-log: 1` set an attribute in `attributes`.
 * An include is replaced with the lines `readInclude` returns for its path, and is kept when it returns null.
 */
export function preprocess(
    lines: string[],
    attributes = new Set<string>(),
    readInclude: (path: string) => string[] | null = () => null
): string[] {
    const kept: string[] = []
    // Each open conditional says whether its lines are kept.
    const openConditionals: boolean[] = []
    for (const line of lines) {
        const isKept = openConditionals.every(Boolean)
        const conditional = CONDITIONAL.exec(line)
        if (conditional !== null) {
            const [, directive, names, inlineText] = conditional
            if (directive === 'endif') openConditionals.pop()
            else {
                const holds = isAnySet(names, attributes) === (directive === 'ifdef')
                if (inlineText === '') openConditionals.push(holds)
                else if (isKept && holds) kept.push(inlineText)
            }
            continue
        }
        if (!isKept) continue
        const attribute = ATTRIBUTE.exec(line)
        if (attribute !== null) {
            if (attribute[1] === '!' || attribute[3] === '!') attributes.delete(attribute[2])
            else attributes.add(attribute[2])
        }
        const includedPath = /^include::([^[]+)\[\]/.exec(line)?.[1]
        const included = includedPath === undefined ? null : readInclude(includedPath)
        if (included === null) kept.push(line)
        else kept.push(...preprocess(included, attributes, readInclude))
    }
    return kept
}

const EMPHASIS_AND_BOLD = [
    /(^|[\s(])'([^'\s][^']*?)'(?=[\s.,;:)]|$)/g,
    /(^|[\s(])\*([^*\s][^*]*?)\*(?=[\s.,;:)]|$)/g,
    /(^|[\s(])_([^_\s][^_]*?)_(?=[\s.,;:)]|$)/g
]

function convertPlainText(text: string): string {
    let converted = text
        .replaceAll('{litdd}', '--')
        .replaceAll('{asterisk}', '*')
        .replaceAll('{tilde}', '~')
        .replaceAll('{caret}', '^')
        .replace(/__([^_\s]+)__/g, '$1')
        .replace(/\{see-(?:git-)?([a-z-]+)\}/g, (_match, command: string) => `See \`git ${command}\`.`)
        .replace(/linkgit:([a-z0-9.-]+)\[\d\]/g, (_match, page: string) => page.replace(/^git-/, 'git '))
        .replace(/<<[^,>]+,([^>]+)>>/g, '$1')
        .replace(/<<([^>]+)>>/g, '$1')
    for (const pattern of EMPHASIS_AND_BOLD) converted = converted.replace(pattern, '$1$2')
    return converted
}

// Text between backticks stays as written, and `+x+` is how asciidoc spells a code span with special characters.
export function convertInline(line: string): string {
    return line
        .split(/(`[^`]+`)/)
        .map((part, index) =>
            index % 2 === 1 ? part.replace(/^`\+(.*)\+`$/, '`$1`') : convertPlainText(part)
        )
        .join('')
}
