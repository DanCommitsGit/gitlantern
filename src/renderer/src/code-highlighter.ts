import { createHighlighterCore, type HighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import { bundledLanguages, type BundledLanguage } from 'shiki/langs'
import { bundledThemes } from 'shiki/themes'

/** A colored run of one line. `style` sets `--shiki-light` and `--shiki-dark` to its color in each theme. */
export interface CodeToken {
    // Where the run starts in its line.
    offset: number
    text: string
    style: Record<string, string>
}

const THEMES = { light: 'github-light', dark: 'github-dark' } as const

// Longer lines stay uncolored, so one minified line can't stall the diff.
const MAX_HIGHLIGHTED_LINE_LENGTH = 1000

let highlighter: Promise<HighlighterCore> | null = null

function loadHighlighter(): Promise<HighlighterCore> {
    highlighter ??= createHighlighterCore({
        themes: [bundledThemes[THEMES.light](), bundledThemes[THEMES.dark]()],
        langs: [],
        engine: createJavaScriptRegexEngine()
    })
    return highlighter
}

// shortcut: matches only extensions and file names that are Shiki language ids or aliases (so `.h` stays
// uncolored), add a lookup table when a common type is missing.
export function languageOf(path: string): BundledLanguage | null {
    const name = (path.split('/').at(-1) ?? path).toLowerCase()
    const dot = name.lastIndexOf('.')
    const extension = dot === -1 ? name : name.slice(dot + 1)
    return Object.hasOwn(bundledLanguages, extension) ? (extension as BundledLanguage) : null
}

/** The tokens of each of `lines`, read in order as one piece of code. */
export async function highlightLines(lines: string[], language: BundledLanguage): Promise<CodeToken[][]> {
    const shiki = await loadHighlighter()
    await shiki.loadLanguage(bundledLanguages[language])
    const { tokens } = shiki.codeToTokens(lines.join('\n'), {
        lang: language,
        themes: THEMES,
        defaultColor: false,
        tokenizeMaxLineLength: MAX_HIGHLIGHTED_LINE_LENGTH
    })
    return tokens.map((lineTokens) => {
        let offset = 0
        return lineTokens.map((token) => {
            const codeToken = { offset, text: token.content, style: token.htmlStyle ?? {} }
            offset += token.content.length
            return codeToken
        })
    })
}
