import { useEffect, useRef, useState } from 'react'
import { createCodeHighlighter, type CodeHighlighter } from './code-highlighter'
import { languageOf } from './code-languages'
import { logError } from './report-errors'
import type { CodeToken } from './shiki-tokens'

/** The syntax tokens of each of `lines` of the file at `path`, or null until they're ready or when it has no language. */
export function useCodeTokens(path: string, lines: string[] | null): CodeToken[][] | null {
    const [highlighted, setHighlighted] = useState<{ lines: string[]; tokens: CodeToken[][] } | null>(null)
    const highlighterRef = useRef<CodeHighlighter | null>(null)

    useEffect(() => () => highlighterRef.current?.dispose(), [])

    useEffect(() => {
        const language = languageOf(path)
        if (language === null || lines === null) return
        let isCurrent = true
        const highlighter = (highlighterRef.current ??= createCodeHighlighter())
        highlighter
            .highlight([lines.join('\n')], language)
            .then(([tokens]) => {
                if (isCurrent && tokens !== null) setHighlighted({ lines, tokens })
            })
            .catch((error: unknown) => {
                if (isCurrent) logError(error)
            })
        return () => {
            isCurrent = false
        }
    }, [path, lines])

    return highlighted !== null && highlighted.lines === lines ? highlighted.tokens : null
}
