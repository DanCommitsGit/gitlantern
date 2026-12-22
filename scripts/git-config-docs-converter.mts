/** One Documentation/config/*.adoc file, or Documentation/config.adoc. */
export interface ConfigDocFile {
    name: string
    text: string
}

const ALLOWED_FROM_MAIN_FILE = new Set(['include.path', 'includeIf.<condition>.path'])

// Attributes the git-config manual defines. An `ifdef` of any attribute is left out, because none are set, and an `ifndef` is kept.
function withoutConditionals(lines: string[]): string[] {
    const kept: string[] = []
    // Each open conditional says whether its lines are kept.
    const openConditionals: boolean[] = []
    for (const line of lines) {
        const conditional = /^(ifdef|ifndef|endif)::[^[]*\[\]\s*$/.exec(line)
        if (conditional === null) {
            if (openConditionals.every(Boolean)) kept.push(line)
        } else if (conditional[1] === 'endif') {
            openConditionals.pop()
        } else {
            openConditionals.push(conditional[1] === 'ifndef')
        }
    }
    return kept
}

// `key`:: or key::, where the key has a dot and is not one of the includeIf conditions listed in config.adoc.
function keyOfLine(line: string): string | null {
    const match = /^`?([A-Za-z][^\s`:]*\.[^\s`:]*)`?(?: \(deprecated\))?::\s*$/.exec(line)
    return match === null ? null : match[1]
}

// A setting named under a `section.*` key, such as `addEmbeddedRepo::` under `advice.*`.
function subKeyOfLine(line: string): string | null {
    return /^\t?([A-Za-z][\w-]*):::?\s*$/.exec(line)?.[1] ?? null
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
        .replace(/\{see-(?:git-)?([a-z-]+)\}/g, (_match, command: string) => `See \`git ${command}\`.`)
        .replace(/linkgit:([a-z0-9.-]+)\[\d\]/g, (_match, page: string) => page.replace(/^git-/, 'git '))
        .replace(/<<[^,>]+,([^>]+)>>/g, '$1')
        .replace(/<<([^>]+)>>/g, '$1')
    for (const pattern of EMPHASIS_AND_BOLD) converted = converted.replace(pattern, '$1$2')
    return converted
}

// Text between backticks stays as written, and `+x+` is how asciidoc spells a code span with special characters.
function convertInline(line: string): string {
    return line
        .split(/(`[^`]+`)/)
        .map((part, index) =>
            index % 2 === 1 ? part.replace(/^`\+(.*)\+`$/, '`$1`') : convertPlainText(part)
        )
        .join('')
}

/**
 * The descriptions in one asciidoc file, by key. A key line is `key::` at the start of a line, and several in a
 * row share the description under them.
 */
export function convertConfigFile(text: string): Record<string, string> {
    const settings: Record<string, string> = {}
    let keys: string[] = []
    let paragraphs: string[] = []
    // True while the lines are a paragraph that more lines continue, and false after a break.
    let isParagraphOpen = false
    let isLiteralBlock = false
    let afterBlankLine = false
    let isReadingKeys = false
    // Set while a `section.*` key's description lists the settings of the section, such as `advice.`.
    let sectionPrefix: string | null = null

    function finishKeys(): void {
        const description = paragraphs
            .map((paragraph) => paragraph.trim())
            .filter((paragraph) => paragraph !== '')
            .join('\n\n')
        for (const key of keys) settings[key] = description
        keys = []
        paragraphs = []
        isParagraphOpen = false
    }

    function addToParagraph(line: string): void {
        if (isParagraphOpen) paragraphs[paragraphs.length - 1] += ` ${line}`
        else paragraphs.push(line)
        isParagraphOpen = true
    }

    for (const rawLine of withoutConditionals(text.split(/\r?\n/))) {
        const key = keyOfLine(rawLine)
        if (key !== null) {
            if (!isReadingKeys) finishKeys()
            keys.push(key)
            sectionPrefix = key.endsWith('.*') ? key.slice(0, -1) : null
            isReadingKeys = true
            afterBlankLine = false
            continue
        }
        if (keys.length === 0) continue
        isReadingKeys = false

        const subKey = sectionPrefix === null ? null : subKeyOfLine(rawLine)
        if (sectionPrefix !== null && subKey !== null) {
            finishKeys()
            keys = [`${sectionPrefix}${subKey}`]
            afterBlankLine = false
            continue
        }

        if (/^----+\s*$/.test(rawLine)) {
            isLiteralBlock = !isLiteralBlock
            isParagraphOpen = false
            if (isLiteralBlock) paragraphs.push('')
            continue
        }
        if (isLiteralBlock) {
            paragraphs[paragraphs.length - 1] +=
                `${paragraphs[paragraphs.length - 1] === '' ? '' : '\n'}${rawLine.replace(/^\t/, '')}`
            continue
        }

        const isIndented = rawLine.startsWith('\t')
        const line = rawLine.trim()
        if (line === '') {
            afterBlankLine = true
            isParagraphOpen = false
        } else if (line === '+') {
            afterBlankLine = false
            isParagraphOpen = false
        } else if (line === '--' || /^include::/.test(line) || /^\/\//.test(line) || /^\[.*\]$/.test(line)) {
            isParagraphOpen = false
        } else if (!isIndented && afterBlankLine && !/;;(\s|$)/.test(line)) {
            // Text after a blank line, outside the description, such as a section's closing remark.
            continue
        } else {
            afterBlankLine = false
            const listTerm = /^(.+?);;\s*(.*)$/.exec(line) ?? /^(`[^`]+`|[\w-]+):::?\s*(.*)$/.exec(line)
            if (listTerm !== null) {
                paragraphs.push(
                    convertInline(listTerm[2] === '' ? listTerm[1] : `${listTerm[1]}: ${listTerm[2]}`)
                )
                isParagraphOpen = true
            } else if (/^[*-] /.test(line)) {
                paragraphs.push(`- ${convertInline(line.slice(2))}`)
                isParagraphOpen = true
            } else {
                addToParagraph(convertInline(line))
            }
        }
    }
    finishKeys()
    return settings
}

/**
 * The descriptions in the files, by key as documented. From `mainFile`, which is config.adoc, only the include
 * settings are used.
 */
export function convertConfigDocs(mainFile: ConfigDocFile, files: ConfigDocFile[]): Record<string, string> {
    const settings: Record<string, string> = {}
    for (const [key, description] of Object.entries(convertConfigFile(mainFile.text))) {
        if (ALLOWED_FROM_MAIN_FILE.has(key)) settings[key] = description
    }
    for (const file of files) Object.assign(settings, convertConfigFile(file.text))
    return settings
}

/** The file names under Documentation/config/ that config.adoc includes, such as `add.adoc`. */
export function includedConfigFiles(mainText: string): string[] {
    return [...mainText.matchAll(/^include::config\/([^[\]/]+\.adoc)\[\]/gm)].map((match) => match[1])
}
