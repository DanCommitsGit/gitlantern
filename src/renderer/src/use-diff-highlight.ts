import { createContext, useEffect, useRef, useState } from 'react'
import type { FileDiff, FileSource } from '../../shared/repository-types'
import { createCodeHighlighter, type CodeHighlighter } from './code-highlighter'
import { languageOf } from './code-languages'
import { toFileText } from './diff-context'
import { tokensByLineNumber, type FileTokens, type TokensOf } from './diff-highlight'
import { logError } from './report-errors'
import type { CodeToken } from './shiki-tokens'

const NO_TOKENS: TokensOf = () => undefined

/** The tokens of the diff being drawn, for its lines to color their text. */
export const LineTokensContext = createContext<TokensOf>(NO_TOKENS)

// The file's lines, or null when it can't be read, such as a symbolic link.
async function readLines(source: FileSource | null): Promise<string[] | null> {
    if (source === null) return []
    try {
        return toFileText(await window.api.readFileSource(source)).lines
    } catch {
        return null
    }
}

function fileTokens(lines: string[] | null, tokens: CodeToken[][] | null): FileTokens | null {
    return lines === null || tokens === null ? null : { lines, tokens }
}

/**
 * The syntax tokens of each line of `diff`, read from both whole versions of the file so code that starts in lines
 * the diff leaves out is still recognized. Lines show uncolored until their tokens are ready.
 */
export function useDiffHighlight(path: string | null, diff: FileDiff | null): TokensOf {
    const textDiff = diff?.kind === 'text' ? diff : null
    // The same file versions keep their tokens while the diff is read again.
    const sourcesKey = JSON.stringify([path, textDiff?.oldSource, textDiff?.newSource])
    const [highlighted, setHighlighted] = useState<{ sourcesKey: string; tokensOf: TokensOf } | null>(null)
    const highlighterRef = useRef<CodeHighlighter | null>(null)

    useEffect(() => () => highlighterRef.current?.dispose(), [])

    useEffect(() => {
        const language = path === null ? null : languageOf(path)
        if (language === null || textDiff === null) return
        let isCurrent = true
        const highlighter = (highlighterRef.current ??= createCodeHighlighter())
        Promise.all([readLines(textDiff.oldSource), readLines(textDiff.newSource)])
            .then(async ([oldLines, newLines]) => {
                if (!isCurrent) return
                const [oldTokens, newTokens] = await highlighter.highlight(
                    [oldLines?.join('\n') ?? null, newLines?.join('\n') ?? null],
                    language
                )
                if (!isCurrent) return
                setHighlighted({
                    sourcesKey,
                    tokensOf: tokensByLineNumber(
                        fileTokens(oldLines, oldTokens),
                        fileTokens(newLines, newTokens)
                    )
                })
            })
            .catch((error: unknown) => {
                if (isCurrent) logError(error)
            })
        return () => {
            isCurrent = false
        }
    }, [path, textDiff, sourcesKey])

    return highlighted?.sourcesKey === sourcesKey ? highlighted.tokensOf : NO_TOKENS
}
