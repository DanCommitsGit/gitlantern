export interface TypedCommandOptions {
    // A backslash outside quotes escapes the next character. On 'win32' it escapes only a quote.
    platform: string
}

export interface Word {
    // The word as git receives it, with quotes removed. Substitutions such as $(…) are left as typed.
    value: string
    start: number
    end: number
    isQuoted: boolean
    // A shell operator such as | && ; > or a line break.
    isOperator: boolean
    // Has a $ or a backtick that the shell replaces with something else.
    hasExpansion: boolean
}

export interface ScannedLine {
    words: Word[]
    // The lines inside $(…) and backticks.
    substitutions: ScannedLine[]
    // The start and end of the text between each pair of quotes.
    quotedRanges: [number, number][]
    // The start and end of each comment, from the # up to the line break.
    commentRanges: [number, number][]
    // Backslashes that stay in a word's value, by position in the text.
    keptBackslashes: { index: number; isInSingleQuotes: boolean }[]
    isInBackticks: boolean
    isQuoteUnfinished: boolean
    endsWithSpace: boolean
    needsShell: boolean
    // Holds shell syntax that can't be split with certainty.
    isUncertain: boolean
}

const OPERATOR = /\|\||&&|;;|\|&|&>>|&>|<<<|<<-|<<|<>|<&|>>|>&|>\||[|&;<>()\n]/y

/** Reads `text` from `position` up to an unmatched `closer`. `end` is where reading stopped. */
function scan(
    text: string,
    position: number,
    closer: ')' | '`' | null,
    options: TypedCommandOptions
): ScannedLine & { end: number } {
    const escapes = options.platform !== 'win32'
    const line: ScannedLine = {
        words: [],
        substitutions: [],
        quotedRanges: [],
        commentRanges: [],
        keptBackslashes: [],
        isInBackticks: closer === '`',
        isQuoteUnfinished: false,
        endsWithSpace: false,
        needsShell: false,
        isUncertain: false
    }
    let word: Word | null = null
    let quote: '"' | "'" | null = null
    let quoteStart = 0
    let openParentheses = 0
    let index = position

    function currentWord(): Word {
        word ??= {
            value: '',
            start: index,
            end: index,
            isQuoted: false,
            isOperator: false,
            hasExpansion: false
        }
        return word
    }
    function finishWord(): void {
        if (word) line.words.push({ ...word, end: index })
        word = null
    }
    function readSubstitution(openerLength: number, inner: ')' | '`'): void {
        const substitution = scan(text, index + openerLength, inner, options)
        const current = currentWord()
        const end = Math.min(substitution.end + 1, text.length)
        current.value += text.slice(index, end)
        current.hasExpansion = true
        line.substitutions.push(substitution)
        line.needsShell = true
        line.isQuoteUnfinished ||= substitution.isQuoteUnfinished
        line.isUncertain ||= substitution.isUncertain || substitution.end >= text.length
        index = end
    }

    while (index < text.length) {
        const character = text[index]
        const next = text[index + 1]
        line.endsWithSpace = false

        if (quote === "'") {
            if (character === '\\') line.keptBackslashes.push({ index, isInSingleQuotes: true })
            if (character === "'") {
                line.quotedRanges.push([quoteStart, index])
                quote = null
            } else currentWord().value += character
            index++
            continue
        }
        if (character === '`' && closer === '`') break
        if (character === '`') {
            readSubstitution(1, '`')
            continue
        }
        if (character === '$') {
            line.needsShell = true
            currentWord().hasExpansion = true
            // Arithmetic, and the $'…' quoting that reads backslashes its own way.
            if (text.startsWith('$((', index) || (!quote && next === "'")) line.isUncertain = true
            else if (next === '(') {
                readSubstitution(2, ')')
                continue
            }
            currentWord().value += character
            index++
            continue
        }
        if (quote === '"') {
            if (character === '"') {
                line.quotedRanges.push([quoteStart, index])
                quote = null
            } else if (character === '\\' && (next === '"' || (escapes && next === '\\'))) {
                currentWord().value += next
                index++
            } else if (character === '\\' && (next === '$' || next === '`')) {
                // The shell reads the next character as text, so it starts no substitution.
                currentWord().value += next
                line.needsShell = true
                index++
            } else {
                if (character === '\\') line.keptBackslashes.push({ index, isInSingleQuotes: false })
                currentWord().value += character
            }
            index++
            continue
        }
        if (character === '#' && !word) {
            // A backtick substitution also ends a comment inside it.
            const ends = [text.indexOf('\n', index), closer === '`' ? text.indexOf('`', index) : -1]
            const end = Math.min(text.length, ...ends.filter((found) => found !== -1))
            line.commentRanges.push([index, end])
            index = end
            continue
        }
        if (character === '"' || character === "'") {
            currentWord().isQuoted = true
            quote = character
            quoteStart = index + 1
            index++
            continue
        }
        if (character === '\\' && next !== undefined && (escapes || next === "'" || next === '"')) {
            // A backslash before a line break joins the two lines.
            if (next !== '\n') currentWord().value += next
            index += 2
            continue
        }
        if (character === ' ' || character === '\t' || character === '\r') {
            finishWord()
            line.endsWithSpace = true
            index++
            continue
        }
        OPERATOR.lastIndex = index
        const operator = OPERATOR.exec(text)?.[0]
        if (operator) {
            finishWord()
            if (operator === ')' && closer === ')' && openParentheses === 0) break
            if (operator === '(') openParentheses++
            if (operator === ')') openParentheses--
            line.words.push({
                value: operator,
                start: index,
                end: index + operator.length,
                isQuoted: false,
                isOperator: true,
                hasExpansion: false
            })
            line.needsShell = true
            line.endsWithSpace = operator === '\n'
            index += operator.length
            continue
        }
        if (character === '\\') line.keptBackslashes.push({ index, isInSingleQuotes: false })
        if (character === '~' && !word && (next === undefined || /[/\s;&|<>()]/.test(next)))
            line.needsShell = true
        currentWord().value += character
        index++
    }
    finishWord()
    if (quote) {
        line.isQuoteUnfinished = true
        line.quotedRanges.push([quoteStart, text.length])
    }
    return { ...line, end: index }
}

export function scanLine(text: string, options: TypedCommandOptions): ScannedLine {
    return scan(text, 0, null, options)
}

export function splitWords(
    text: string,
    options: TypedCommandOptions
): Pick<ScannedLine, 'words' | 'isQuoteUnfinished' | 'endsWithSpace'> {
    const { words, isQuoteUnfinished, endsWithSpace } = scanLine(text, options)
    return { words, isQuoteUnfinished, endsWithSpace }
}

export function needsShell(text: string, options: TypedCommandOptions): boolean {
    return scanLine(text, options).needsShell
}
