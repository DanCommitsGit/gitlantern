import { useState, type ClipboardEvent, type RefObject } from 'react'
import { cleanPastedText } from '../../../shared/typed-command/clean-pasted-text'
import { scanLine } from '../../../shared/typed-command/split-words'
import type { CommandName } from '../../../shared/typed-command/suggestion-types'
import { isOnlyGit, isPastedCommand, isTypedCommand, pastedBreaks } from './typed-line-text'

interface TypedInput {
    // Where suggestions go.
    cursor: number
    readCursor(): void
    // Writes `text` over the range from `start` to `end`.
    insert(text: string, start: number, end: number): void
    // `isChoosing` while a list of choices is open, where no command is typed.
    paste(event: ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>, isChoosing: boolean): void
    // Turns `git git` with the cursor at its end into `git `, and says whether it did.
    dropSecondGit(): boolean
}

/** What the input of Search commands does for typed git commands. */
export function useTypedInput(
    inputRef: RefObject<HTMLTextAreaElement | null>,
    query: string,
    // Empty until git's commands and the aliases are read.
    gitCommands: CommandName[]
): TypedInput {
    const [cursor, setCursor] = useState(query.length)
    const options = { platform: window.api.platform }

    const readCursor = (): void => setCursor(inputRef.current?.selectionEnd ?? 0)

    // execCommand, so Ctrl+Z takes the text out again.
    function insert(text: string, start: number, end: number): void {
        const input = inputRef.current
        if (input === null) return
        input.focus()
        input.setSelectionRange(start, end)
        document.execCommand(text === '' ? 'delete' : 'insertText', false, text)
        readCursor()
    }

    function paste(event: ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>, isChoosing: boolean): void {
        const pasted = event.clipboardData.getData('text/plain')
        const { selectionStart, selectionEnd } = event.currentTarget
        const start = selectionStart ?? query.length
        const end = selectionEnd ?? query.length
        const before = query.slice(0, start)
        const isQuoted = isTypedCommand(before, options) && scanLine(before, options).isQuoteUnfinished
        const cleaned = isChoosing || isQuoted ? '' : cleanPastedText(pasted, options)
        if (cleaned !== '' && isPastedCommand(query, cleaned, options)) {
            event.preventDefault()
            // A pasted command replaces the `git ` already in the box, so the line doesn't start with git twice.
            if (isOnlyGit(query, options) && isTypedCommand(cleaned, options))
                insert(cleaned, 0, query.length)
            else if (isTypedCommand(cleaned, options)) insert(cleaned, start, end)
            else insert(pastedBreaks(before, cleaned, options), start, end)
        } else if (/[\r\n]/.test(pasted)) {
            event.preventDefault()
            insert(pastedBreaks(before, pasted, options), start, end)
        }
    }

    function dropSecondGit(): boolean {
        const input = inputRef.current
        // Someone's alias called git has to be typed as it is.
        const isAlias = gitCommands.some((command) => command.name === 'git')
        if (input === null || gitCommands.length === 0 || isAlias) return false
        if (input.value !== 'git git' || input.selectionStart !== input.value.length) return false
        insert('', 'git '.length, input.value.length)
        return true
    }

    return { cursor, readCursor, insert, paste, dropSecondGit }
}
