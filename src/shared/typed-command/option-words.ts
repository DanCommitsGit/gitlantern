// Loose matching of options, for finding what may be dangerous. It matches too much on purpose, so it can't prove
// that a command is safe.

/** True when `word` is `longOption` or a shortening of it, with or without a value. */
export function isLongOption(word: string, longOption: string): boolean {
    const [name] = word.split('=')
    return name.length > 2 && longOption.startsWith(name)
}

/** True when `word` is a single-dash option or bundle of options that holds `letter`. */
export function hasShortOption(word: string, letter: string): boolean {
    return /^-[^-]/.test(word) && word.includes(letter, 1)
}

/** True when a word is one of `longOptions`, shortened or not, or bundles one of `letters`. */
export function hasOption(words: readonly string[], longOptions: readonly string[], letters = ''): boolean {
    return words.some(
        (word) =>
            longOptions.some((longOption) => isLongOption(word, longOption)) ||
            [...letters].some((letter) => hasShortOption(word, letter))
    )
}

/** The words that are options, leaving out paths after `--` and the values that other options take. */
export function optionsOf(words: readonly string[], takesValue: (word: string) => boolean): string[] {
    const options: string[] = []
    for (let index = 0; index < words.length && words[index] !== '--'; index++) {
        const word = words[index]
        if (word.startsWith('-')) options.push(word)
        if (takesValue(word)) index++
    }
    return options
}

/** The words that aren't options. Words after `--` are all operands. */
export function operandsOf(words: readonly string[], optionsWithValue: readonly string[] = []): string[] {
    const operands: string[] = []
    for (let index = 0; index < words.length; index++) {
        const word = words[index]
        if (word === '--') return [...operands, ...words.slice(index + 1)]
        if (optionsWithValue.includes(word)) index++
        else if (!word.startsWith('-')) operands.push(word)
    }
    return operands
}
