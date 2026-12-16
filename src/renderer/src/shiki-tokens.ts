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

const THEMES = { light: 'github-light', dark: 'github-dark-default' } as const

let highlighter: Promise<HighlighterCore> | null = null

function loadHighlighter(): Promise<HighlighterCore> {
    highlighter ??= createHighlighterCore({
        themes: [bundledThemes[THEMES.light](), bundledThemes[THEMES.dark]()],
        langs: [],
        engine: createJavaScriptRegexEngine()
    })
    return highlighter
}

/** The tokens of each line of `code`. */
export async function tokenizeCode(code: string, language: BundledLanguage): Promise<CodeToken[][]> {
    const shiki = await loadHighlighter()
    await shiki.loadLanguage(bundledLanguages[language])
    const { tokens } = shiki.codeToTokens(code, { lang: language, themes: THEMES, defaultColor: false })
    return tokens.map((lineTokens) => {
        let offset = 0
        return lineTokens.map((token) => {
            const codeToken = { offset, text: token.content, style: token.htmlStyle ?? {} }
            offset += token.content.length
            return codeToken
        })
    })
}
