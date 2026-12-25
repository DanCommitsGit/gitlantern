import { scanLine, type TypedCommandOptions } from './split-words'

// "# " isn't here: a line starting with # is a comment.
const PROMPT = /^\s*[$>%] +(?=git(\.exe)?(\s|$))/i
// A terminal that shows this kind of prompt also shows "> " before the rest of an unfinished line.
const SHELL_PROMPT = /^\s*[$%] +(?=git(\.exe)?(\s|$))/i
// A command ending in one of these isn't complete without a next command.
const OPERATORS_NEEDING_A_COMMAND = ['&&', '||', '|', '|&']
const JOINING_OPERATORS = [...OPERATORS_NEEDING_A_COMMAND, ';', '&']

function withoutCodeFence(lines: string[]): string[] {
    const first = lines.findIndex((line) => line.trim() !== '')
    const last = lines.findLastIndex((line) => line.trim() !== '')
    const isFenced = first < last && lines[first].trim().startsWith('```') && lines[last].trim() === '```'
    return isFenced ? lines.slice(first + 1, last) : lines
}

function isBlankOrComment(line: string): boolean {
    return /^\s*(#|$)/.test(line)
}

function needsNextCommand(command: string, options: TypedCommandOptions): boolean {
    const last = scanLine(command, options).words.at(-1)
    return !!last?.isOperator && OPERATORS_NEEDING_A_COMMAND.includes(last.value)
}

/** Turns pasted text into one line. A line break inside quotes stays. */
export function cleanPastedText(text: string, options: TypedCommandOptions): string {
    const lines = withoutCodeFence(text.split(/\r\n|\r|\n/))
    const hasSeveralLines = lines.filter((line) => !isBlankOrComment(line)).length > 1
    const commands: string[] = []
    let unfinished = ''
    let isInsideQuote = false
    let isContinued = false
    const hasShellPrompt = lines.some((line) => SHELL_PROMPT.test(line))

    for (const pasted of lines) {
        let line = pasted
        if (hasShellPrompt && isInsideQuote) line = pasted.replace(/^>( |$)/, '')
        else if (hasShellPrompt && (isContinued || needsNextCommand(commands.at(-1) ?? '', options)))
            line = pasted.replace(/^\s*>( |$)/, '')
        // A blank line ends a continued line.
        if (isContinued && line.trim() === '') {
            commands.push(unfinished.trimEnd())
            isContinued = false
        }
        // A comment line after a continued line ends the command, as in a terminal.
        if (!isInsideQuote && !isContinued && isBlankOrComment(line)) continue
        let joined: string
        if (isInsideQuote) joined = `${unfinished}\n${line}`
        else {
            const typed = line.replace(PROMPT, '')
            if (!isContinued) joined = typed.trimStart()
            else joined = unfinished + (/\s$/.test(unfinished) ? typed.trimStart() : typed)
        }

        const scanned = scanLine(joined, options)
        const comment = scanned.commentRanges.at(0)
        // A trailing comment would hide the commands joined after it.
        if (comment && (hasSeveralLines || isContinued)) joined = joined.slice(0, comment[0])
        isInsideQuote = scanned.isQuoteUnfinished
        // A backslash at the end of a comment continues nothing.
        isContinued = !isInsideQuote && !comment && /(?<!\\)(\\\\)*\\$/.test(joined)
        if (isContinued) unfinished = joined.slice(0, -1)
        else if (isInsideQuote) unfinished = joined
        else commands.push(joined.trimEnd())
    }
    // With no line after it, a trailing backslash is part of the text, such as the end of a folder path.
    if (isContinued) commands.push(`${unfinished}\\`)
    else if (isInsideQuote) commands.push(unfinished.trimEnd())

    return commands.reduce((result, command) => {
        if (!result) return command
        const before = scanLine(result, options).words.at(-1)
        const after = scanLine(command, options).words[0]
        const isJoined = [before, after].some(
            (word) => word?.isOperator && JOINING_OPERATORS.includes(word.value)
        )
        return `${result}${isJoined ? ' ' : ' && '}${command}`
    }, '')
}
