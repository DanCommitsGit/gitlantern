import { isGit, type TypedCommandProblem } from '../../../shared/typed-command/read-typed-command'
import { scanLine, type TypedCommandOptions } from '../../../shared/typed-command/split-words'

/** Whether Search commands reads what was typed as a git command. */
export function isTypedCommand(query: string, options: TypedCommandOptions): boolean {
    const firstWord = /^\s*(\S+)\s/.exec(query)?.[1]
    return firstWord !== undefined && isGit(firstWord, options)
}

/** Whether nothing follows `git`, so there is no command to run. */
export function isOnlyGit(query: string, options: TypedCommandOptions): boolean {
    return isGit(query.trim(), options)
}

/** `text` with each line break shown as a mark, for places that have one line. */
export function oneLine(text: string): string {
    return text.replace(/\r\n|\r|\n/g, ' ↵ ')
}

/**
 * `pasted` as it goes into the box after `before`. In a git command, a line break inside quotes stays. Any other
 * becomes a space, so it doesn't start another command.
 */
export function pastedBreaks(before: string, pasted: string, options: TypedCommandOptions): string {
    const text = pasted.replace(/\r\n|\r/g, '\n')
    return text.replace(/\n/g, (lineBreak: string, index: number) => {
        const line = before + text.slice(0, index)
        const isQuoted = isTypedCommand(line, options) && scanLine(line, options).isQuoteUnfinished
        return isQuoted ? lineBreak : ' '
    })
}

export const NO_REPOSITORY_REASON = 'Open a repository to run git commands'

/** Why a line can't be run as it is. */
export function problemText({ problem, placeholder }: TypedCommandProblem): string | null {
    if (problem === 'unfinished-quote') return 'Close the quote to run this command'
    if (problem === 'placeholder') return `Replace ${placeholder} with a real value`
    if (problem === 'not-git') return 'Only git commands can run here'
    return null
}

/** Whether pasted text is cleaned up: in an empty box, or when it is a git command, with or without a prompt. */
export function isPastedCommand(query: string, cleanedText: string, options: TypedCommandOptions): boolean {
    return query === '' || isGit(cleanedText.trim().split(/\s/)[0], options)
}
