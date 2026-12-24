export interface CommitMessage {
    summary: string
    description: string
}

const BLANK_LINE = /\n[ \t]*\n/

function normalizeLineEndings(text: string): string {
    return text.replace(/\r\n?/g, '\n')
}

// Git takes the text up to the first blank line as the summary, so a summary can span several lines.
export function splitCommitMessage(message: string): CommitMessage {
    const text = normalizeLineEndings(message)
        .replace(/^\s*\n/, '')
        .trimEnd()
    const blankLine = BLANK_LINE.exec(text)
    if (blankLine === null) return { summary: text, description: '' }
    return {
        summary: text.slice(0, blankLine.index),
        description: text.slice(blankLine.index + blankLine[0].length).replace(/^\s*\n/, '')
    }
}

// The summary as `git log` shows it, with its lines joined by spaces.
export function oneLineSummary(summary: string): string {
    return summary
        .trim()
        .split(/\s*\n\s*/)
        .join(' ')
}

/** The message offered for one commit made of `commit` and `previous`, the commit before it. */
export function squashedMessage(previous: CommitMessage, commit: CommitMessage): CommitMessage {
    return {
        summary: previous.summary,
        description: [previous.description, commit.summary, commit.description]
            .filter((part) => part !== '')
            .join('\n\n')
    }
}

/**
 * The message after pasting text over the summary's characters from `start` to `end`. When the summary then holds a
 * blank line, everything after the blank line moves ahead of the description. null when the summary holds none.
 */
export function pasteIntoSummary(
    message: CommitMessage,
    start: number,
    end: number,
    pasted: string
): CommitMessage | null {
    const summary = normalizeLineEndings(
        message.summary.slice(0, start) + pasted + message.summary.slice(end)
    )
    if (!BLANK_LINE.test(summary)) return null
    const split = splitCommitMessage(summary)
    return {
        summary: split.summary,
        description: [split.description, message.description.trim()]
            .filter((text) => text !== '')
            .join('\n\n')
    }
}
