import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { setupEnvironment } from 'dugite'
import { describe, expect, it } from 'vitest'
import { textForShell } from '../../shared/typed-command/shell-text'
import { scanLine } from '../../shared/typed-command/split-words'

const options = { platform: process.platform }
// On Windows, the sh that comes with the included git.
const shell =
    process.platform === 'win32'
        ? join(dirname(dirname(setupEnvironment({}).gitLocation)), 'usr', 'bin', 'sh.exe')
        : '/bin/sh'

function wordsFromShell(line: string): string[] {
    // On stdin, because Git for Windows' sh halves backslashes in an argument passed by a Windows program.
    const output = execFileSync(shell, [], { input: textForShell(line, options), encoding: 'utf8' })
    return output.split('\n').slice(0, -1)
}

describe('textForShell run by sh', () => {
    it.each([
        'src\\app.txt',
        '"C:\\new folder\\x"',
        "'a\\b'",
        '"a \\"b\\""',
        '"a \\$b"',
        '"a \\`b"',
        "'it'\\''s fixed'",
        "'a'\\''b c'",
        '\\"a\\"',
        "a\\\\\\'",
        '\\\\server\\share',
        '"\\\\server\\share"',
        'a\\\\ "b\\\\c"'
    ])('hands over the scanned words of %s', (typed) => {
        const line = `printf '%s\\n' ${typed}`
        const scanned = scanLine(line, options).words.slice(2)
        expect(wordsFromShell(line)).toEqual(scanned.map((word) => word.value))
    })

    it.each([
        "printf '%s\\n' $(printf %s src\\x)",
        'printf \'%s\\n\' "$(printf %s src\\x)"',
        "printf '%s\\n' `printf %s src\\x`"
    ])('hands over the scanned words inside the substitution of %s', (line) => {
        const inner = scanLine(line, options).substitutions[0].words.slice(2)
        expect(wordsFromShell(line)).toEqual(inner.map((word) => word.value))
    })

    // Elsewhere sh halves these backslashes, and textForShell changes nothing.
    it.runIf(process.platform === 'win32')('keeps quoted backslashes inside backticks', () => {
        const line = "printf '%s\\n' `printf %s 'src\\\\x'`"
        const inner = scanLine(line, options).substitutions[0].words.slice(2)
        expect(wordsFromShell(line)).toEqual(inner.map((word) => word.value))
    })
})
