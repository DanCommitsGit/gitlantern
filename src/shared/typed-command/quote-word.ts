import type { TypedCommandOptions } from './split-words'

const NEEDS_NO_QUOTES = /^[\p{L}\p{M}\p{N}_./@{}:+,%=^-]+$/u
// The shell expands {a,b} and {1..3}.
const BRACE_EXPANSION = /\{.*(,|\.\.).*\}/

/** The text to type so that git receives `word` as one argument. */
export function quoteWord(word: string, { platform }: TypedCommandOptions): string {
    if (NEEDS_NO_QUOTES.test(word) && !BRACE_EXPANSION.test(word)) return word
    // A backslash outside single quotes is part of a path on Windows. $ and ` are escaped everywhere, because a line
    // that needs a shell runs in sh on every platform.
    const special = platform === 'win32' ? /["$`]/g : /["\\$`]/g
    return `"${word.replace(special, '\\$&')}"`
}
