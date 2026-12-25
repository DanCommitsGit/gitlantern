const ESCAPE = '\x1b'
const BELL = '\x07'

// Control sequences, operating system commands and the shorter escape codes.
const SEQUENCE = new RegExp(
    `${ESCAPE}(?:\\[[0-?]*[ -/]*[@-~]|\\][^${BELL}${ESCAPE}]*(?:${BELL}|${ESCAPE}\\\\)|(?![\\[\\]])[ -/]*[0-~])`,
    'g'
)
// The start of one of those, cut off at the end of the text.
const UNFINISHED_SEQUENCE = new RegExp(
    `${ESCAPE}(?:\\[[0-?]*[ -/]*|\\][^${BELL}${ESCAPE}]*${ESCAPE}?|[ -/]*)$`
)
// A longer unfinished sequence is taken as broken and dropped.
const MAX_HELD_LENGTH = 4096

/**
 * Removes escape codes other than colors from text that arrives in pieces. A code cut off at the end of a piece is
 * held back until the next one.
 */
export function createEscapeFilter(): (piece: string) => string {
    let held = ''
    return (piece) => {
        let text = held + piece
        const unfinished = UNFINISHED_SEQUENCE.exec(text)
        held = unfinished !== null && unfinished[0].length <= MAX_HELD_LENGTH ? unfinished[0] : ''
        if (unfinished !== null) text = text.slice(0, unfinished.index)
        return text.replace(SEQUENCE, (sequence) =>
            sequence.startsWith(`${ESCAPE}[`) && sequence.endsWith('m') ? sequence : ''
        )
    }
}
