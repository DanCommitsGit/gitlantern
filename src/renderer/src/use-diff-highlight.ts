import { createContext, useEffect, useState } from 'react'
import type { DiffHunk, DiffLine } from '../../shared/repository-types'
import { highlightLines, type CodeToken } from './code-highlighter'
import { languageOf } from './code-languages'
import type { DiffPiece } from './diff-context'
import { codeSides } from './diff-highlight'
import { logError } from './report-errors'

export type LineTokens = Map<DiffLine, CodeToken[]>

const NO_TOKENS: LineTokens = new Map()

/** The tokens of the diff being drawn, for its lines to color their text. */
export const LineTokensContext = createContext<LineTokens>(NO_TOKENS)

/** The syntax tokens of each shown line. Lines show uncolored until their tokens are ready. */
export function useDiffHighlight(path: string | null, pieces: DiffPiece[], hunks: DiffHunk[]): LineTokens {
    const [lineTokens, setLineTokens] = useState<LineTokens>(NO_TOKENS)

    useEffect(() => {
        const language = path === null ? null : languageOf(path)
        // Tokens from the previous file stay in state but match none of these lines.
        if (language === null) return
        let isCurrent = true
        const sides = codeSides(pieces, hunks)
        const texts = (lines: DiffLine[]): string[] => lines.map((line) => line.text)
        Promise.all([highlightLines(texts(sides.old), language), highlightLines(texts(sides.new), language)])
            .then(([oldTokens, newTokens]) => {
                if (!isCurrent) return
                const result: LineTokens = new Map()
                sides.new.forEach((line, index) => result.set(line, newTokens[index]))
                sides.old.forEach((line, index) => {
                    if (!result.has(line)) result.set(line, oldTokens[index])
                })
                setLineTokens(result)
            })
            .catch(logError)
        return () => {
            isCurrent = false
        }
    }, [path, pieces, hunks])

    return lineTokens
}
