import { hasOption, isLongOption, operandsOf, optionsOf } from './option-words'

const OPTIONS_WITH_VALUE = ['-o', '--push-option', '--repo', '--receive-pack', '--exec']
const SAFE_OPTIONS = [
    '-u',
    '--set-upstream',
    '--tags',
    '--follow-tags',
    '-n',
    '--dry-run',
    '--no-verify',
    '--atomic',
    '-v',
    '-q',
    '--progress'
]

/** True when the words of a push prove that nothing on the remote is overwritten or deleted. */
export function isProvablySafePush(words: readonly string[]): boolean {
    for (let index = 0; index < words.length; index++) {
        const word = words[index]
        if (word === '--') return words.slice(index + 1).every(isSafeOperand)
        if (word === '-o' || word === '--push-option') index++
        else if (/^(-o.|--push-option=)/.test(word) || SAFE_OPTIONS.includes(word)) continue
        else if (word.startsWith('-') || !isSafeOperand(word)) return false
    }
    return true
}

function isSafeOperand(word: string): boolean {
    return !/^[+:]/.test(word)
}

/** True when the push only says what it would send. */
export function isDryRunPush(words: readonly string[]): boolean {
    const options = optionsOf(words, (word) => OPTIONS_WITH_VALUE.includes(word) || /^-[^-o]*o$/.test(word))
    return (
        (options.includes('--dry-run') || options.includes('-n')) &&
        !options.some((option) => isLongOption(option, '--no-dry-run'))
    )
}

export interface PushWords {
    // The remote's name or address, when the command names one.
    remote: string | null
    overwrites: boolean
    // The refs a `:name` or `--delete` removes, or null when the push deletes none.
    deletes: string[] | null
}

export function readPushWords(words: readonly string[]): PushWords {
    const [remote, ...refspecs] = operandsOf(words, OPTIONS_WITH_VALUE)
    const overwrites =
        hasOption(words, ['--force', '--force-with-lease', '--mirror'], 'f') ||
        refspecs.some((refspec) => refspec.startsWith('+'))
    const isDelete = hasOption(words, ['--delete'], 'd')
    const deleted = refspecs
        .filter((refspec) => isDelete || /^\+?:./.test(refspec))
        .map((refspec) => refspec.replace(/^\+?:/, ''))
    const deletes = deleted.length > 0 || isDelete || hasOption(words, ['--prune', '--mirror'])
    return { remote: remote ?? null, overwrites, deletes: deletes ? deleted : null }
}
