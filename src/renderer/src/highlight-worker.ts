import type { BundledLanguage } from 'shiki/langs'
import { tokenizeCode, type CodeToken } from './shiki-tokens'

/** Code to color, with null for a file that couldn't be read. */
export interface HighlightRequest {
    codes: (string | null)[]
    language: BundledLanguage
}

export type HighlightResponse =
    { kind: 'tokens'; tokens: (CodeToken[][] | null)[] } | { kind: 'error'; message: string }

self.onmessage = async (event: MessageEvent<HighlightRequest>) => {
    const { codes, language } = event.data
    let response: HighlightResponse
    try {
        const tokens = await Promise.all(
            codes.map((code) => (code === null ? null : tokenizeCode(code, language)))
        )
        response = { kind: 'tokens', tokens }
    } catch (error) {
        response = { kind: 'error', message: error instanceof Error ? error.message : String(error) }
    }
    self.postMessage(response)
}
