import type { BundledLanguage } from 'shiki/langs'
import type { HighlightRequest, HighlightResponse } from './highlight-worker'
import type { CodeToken } from './shiki-tokens'

/** Colors code in a worker, so a long file or line never holds up the window. */
export interface CodeHighlighter {
    // A new call cancels the one still running, whose promise rejects.
    highlight(codes: (string | null)[], language: BundledLanguage): Promise<(CodeToken[][] | null)[]>
    dispose(): void
}

export function createCodeHighlighter(): CodeHighlighter {
    let worker: Worker | null = null
    let cancelRunning: (() => void) | null = null

    function stopWorker(): void {
        worker?.terminate()
        worker = null
        cancelRunning?.()
        cancelRunning = null
    }

    return {
        highlight(codes, language) {
            if (cancelRunning !== null) stopWorker()
            worker ??= new Worker(new URL('./highlight-worker.ts', import.meta.url), { type: 'module' })
            const running = worker
            return new Promise((resolve, reject) => {
                cancelRunning = () => reject(new Error('Highlighting was cancelled'))
                running.onmessage = (event: MessageEvent<HighlightResponse>) => {
                    cancelRunning = null
                    if (event.data.kind === 'tokens') resolve(event.data.tokens)
                    else reject(new Error(event.data.message))
                }
                running.onerror = (event) => {
                    cancelRunning = null
                    reject(new Error(event.message))
                }
                running.postMessage({ codes, language } satisfies HighlightRequest)
            })
        },
        dispose: stopWorker
    }
}
