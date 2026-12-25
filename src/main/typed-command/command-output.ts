import { stripVTControlCharacters } from 'node:util'
import { withoutUrlCredentials } from '../../shared/url-credentials'
import { withoutOverwrittenText } from '../git/progress-lines'

export const MAX_OUTPUT_LENGTH = 512 * 1024

function withoutSecrets(text: string): string {
    // The pattern is slow on long text that holds no URL.
    return text.includes('://') ? withoutUrlCredentials(text) : text
}

// Cuts off the host of a URL at the very end, which may be a password whose `@` has not arrived yet.
function withoutUnfinishedUrl(line: string): string {
    const hostStart = line.lastIndexOf('://') + 3
    if (hostStart === 2 || /[\s/@'"]/.test(line.slice(hostStart))) return line
    return line.slice(0, hostStart)
}

/** Drops the text of the line that a carriage return has already replaced. */
function withoutReplacedText(line: string): string {
    let end = line.length
    while (line[end - 1] === '\r') end--
    return line.slice(line.lastIndexOf('\r', end - 1) + 1)
}

/**
 * The output of a command as a terminal would show it, no longer than MAX_OUTPUT_LENGTH characters. `keep` says
 * which end of longer output stays.
 */
export class CommandOutput {
    private finishedLines = ''
    private lastLine = ''
    isCut = false
    /** The start of the output is kept and has reached the limit, so nothing more is taken. */
    isFull = false

    constructor(private readonly keep: 'start' | 'end') {}

    add(piece: string): void {
        if (this.isFull) return
        const text = this.lastLine + piece
        const lineStart = text.lastIndexOf('\n') + 1
        this.finishedLines += withoutSecrets(withoutOverwrittenText(text.slice(0, lineStart)))
        this.lastLine = withoutReplacedText(text.slice(lineStart))
        if (this.finishedLines.length + this.lastLine.length > MAX_OUTPUT_LENGTH) this.cut()
    }

    private cut(): void {
        this.isCut = true
        // Before cutting, so that no cut can leave a password without the URL that marks it.
        this.lastLine = withoutSecrets(this.lastLine)
        if (this.keep === 'start') {
            const start = (this.finishedLines + this.lastLine).slice(0, MAX_OUTPUT_LENGTH)
            const lineStart = start.lastIndexOf('\n') + 1
            this.finishedLines = lineStart === 0 ? start : start.slice(0, lineStart)
            this.lastLine = ''
            this.isFull = true
        } else if (this.lastLine.length >= MAX_OUTPUT_LENGTH) {
            this.finishedLines = ''
            this.lastLine = this.lastLine.slice(-MAX_OUTPUT_LENGTH)
        } else {
            const excess = this.finishedLines.length + this.lastLine.length - MAX_OUTPUT_LENGTH
            this.finishedLines = this.finishedLines.slice(this.finishedLines.indexOf('\n', excess - 1) + 1)
        }
    }

    /** Whether the last line has text and neither a line end nor a carriage return after it. */
    get endsInPrompt(): boolean {
        return !this.lastLine.endsWith('\r') && stripVTControlCharacters(this.lastLine) !== ''
    }

    /** `isMoreExpected` hides a URL at the very end, whose password may be only partly there. */
    text(isMoreExpected: boolean): string {
        let lastLine = withoutSecrets(withoutOverwrittenText(this.lastLine))
        if (isMoreExpected) lastLine = withoutUnfinishedUrl(lastLine)
        return this.finishedLines + lastLine
    }
}
