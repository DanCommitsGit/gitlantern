import { convertInline, preprocess } from './asciidoc-text.mts'

export interface CommandDocOption {
    // Every spelling, such as -f and --force. A long spelling that needs a value ends with =.
    names: string[]
    description: string
}

export interface CommandDoc {
    summary: string
    options: CommandDocOption[]
}

/** The commands that command-list.txt names, such as `add`. */
export function listedCommands(commandList: string): string[] {
    return [...commandList.matchAll(/^git-([\w-]+)\s/gm)].map((match) => match[1])
}

/** The paths a file includes, apart from the config documentation. */
export function includedDocFiles(text: string): string[] {
    return [...text.matchAll(/^include::([^[{]+\.(?:adoc|txt))\[\]/gm)]
        .map((match) => match[1])
        .filter((path) => !/(^|\/)config\//.test(path))
}

// A term such as `-f`::, --[no-]verify:: or `-o <string>`::.
const OPTION_TERM = /^`?(-.*?)`?::\s*$/
// A line that names something a description lists.
const TERM = /::\s*$/

function spellingsOfTerm(term: string): string[] {
    return term.split(/`?(?:,\s+|\s*\|\s*)`?(?=-)/).flatMap((spelling) => {
        const match = /^(--?)(\[no-\]|\(no-\))?([A-Za-z0-9][\w-]*)(=(?=[<(])|\[?=|\[| |<|$)/.exec(spelling)
        if (match === null) return []
        const [, dashes, negation, word, after] = match
        const name = `${dashes}${word}${dashes === '--' && after === '=' ? '=' : ''}`
        return negation === undefined ? [name] : [name, `${dashes}no-${word}`]
    })
}

function firstSentence(paragraph: string): string {
    // asciidoc writes a literal brace as \{.
    const text = paragraph.replaceAll('`', '').replace(/\\([{}])/g, '$1')
    return /^.*?(?<!\be\.g|\bi\.e|\betc|\bvs)[.!?](?=\s+[A-Z(-]|$)/.exec(text)?.[0] ?? text
}

// A sentence that says where an option applies, and not what it does.
const ONLY_VALID = /^(This option is|These options are) only (valid|useful)\b/

/** The options of one page, each with the first sentence of its description. A spelling is listed once. */
function readOptions(lines: string[]): CommandDocOption[] {
    const options: CommandDocOption[] = []
    const seen = new Set<string>()
    let terms: string[] = []
    let paragraph: string[] = []

    function finishOption(): void {
        const description = firstSentence(convertInline(paragraph.join(' ')).replace(/:$/, '.'))
        const names = terms.filter((name) => !seen.has(name))
        if (names.length > 0 && description !== '') {
            for (const name of names) seen.add(name)
            options.push({ names, description })
        }
        terms = []
        paragraph = []
    }

    for (const rawLine of lines) {
        const line = rawLine.trim()
        const term = OPTION_TERM.exec(rawLine)?.[1]
        if (term !== undefined) {
            if (paragraph.length > 0) finishOption()
            terms.push(...spellingsOfTerm(term))
        } else if (terms.length === 0) {
            continue
        } else if (TERM.test(line)) {
            if (paragraph.length > 0) finishOption()
        } else if (line === '' || line === '+' || line === '--' || /^(----|\[)/.test(line)) {
            if (ONLY_VALID.test(paragraph.join(' '))) paragraph = []
            else if (paragraph.length > 0) finishOption()
        } else if (!line.startsWith('//')) {
            paragraph.push(line)
        }
    }
    finishOption()
    return options
}

/** One git-<command>.adoc page. `files` holds the included files by path. */
export function convertCommandDoc(
    command: string,
    text: string,
    files: ReadonlyMap<string, string>
): CommandDoc {
    const lines = preprocess(
        text.split(/\r?\n/),
        new Set([`git-${command}`]),
        (path) => files.get(path)?.split(/\r?\n/) ?? null
    )
    const name = /^NAME\n-+\n+([\s\S]*?)\n\n/m.exec(`${lines.join('\n')}\n\n`)?.[1] ?? ''
    const summary = convertInline(name.replaceAll('\n', ' '))
        .replace(/^.*?\s-\s/, '')
        .replaceAll('`', '')
    return { summary, options: readOptions(lines) }
}
