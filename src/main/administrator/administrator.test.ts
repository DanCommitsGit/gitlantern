import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { testGitPath } from '../git/test-repository'
import { runPromptingProgram, type AdministratorCommand } from './administrator'
import { linuxArguments, linuxResult } from './linux'
import { macosArguments, macosResult } from './macos'
import { needsAdministrator } from './needs-administrator'
import { shellCommandLine } from './posix-shell'
import {
    quotePowerShell,
    quoteWindowsArgument,
    startScript,
    windowsInvocation,
    windowsPowerShellPath,
    windowsResult
} from './windows'

const AWKWARD_VALUES = [
    'a "double" and \'single\' quote',
    '%PATH% $(whoami) `whoami` ${HOME}',
    'curly \u2018single\u2019 \u201adouble\u201b \u201cquotes\u201d',
    'two\nlines',
    'ends with a backslash\\',
    'backslashes \\\\" before a quote',
    'h\u00e9llo \u65e5\u672c',
    ''
]

const ONE: AdministratorCommand = { program: '/usr/bin/git', arguments: ['config', "it's"] }

describe('quoting for a POSIX shell', () => {
    it('keeps every character inside single quotes and stops at the first failure', () => {
        expect(shellCommandLine([ONE, ONE])).toBe(
            "'/usr/bin/git' 'config' 'it'\\''s' && '/usr/bin/git' 'config' 'it'\\''s'"
        )
        for (const value of AWKWARD_VALUES) {
            expect(shellCommandLine([{ program: 'git', arguments: [value] }])).toBe(
                `'git' '${value.replaceAll("'", "'\\''")}'`
            )
        }
    })

    // Windows passes sh one command line, which can change the values before sh reads them.
    it.skipIf(process.platform === 'win32')('gives sh each value as it is', () => {
        for (const value of AWKWARD_VALUES) {
            const line = shellCommandLine([{ program: 'printf', arguments: ['%s', value] }])
            expect(execFileSync('/bin/sh', ['-c', line], { encoding: 'utf8' })).toBe(value)
        }
    })

    it('passes the command line to osascript as an argument', () => {
        expect(macosArguments([ONE]).at(-1)).toBe(shellCommandLine([ONE]))
    })

    it('uses a shell with pkexec only for several commands', () => {
        expect(linuxArguments([ONE])).toEqual(['--disable-internal-agent', ONE.program, ...ONE.arguments])
        expect(linuxArguments([ONE, ONE])).toEqual([
            '--disable-internal-agent',
            '/bin/sh',
            '-c',
            shellCommandLine([ONE, ONE])
        ])
    })
})

describe('quoting for Windows', () => {
    it('escapes quotes and trailing backslashes', () => {
        expect(quoteWindowsArgument('a "b"')).toBe('"a \\"b\\""')
        expect(quoteWindowsArgument('end\\')).toBe('"end\\\\"')
        expect(quoteWindowsArgument('')).toBe('""')
        expect(quotePowerShell("it's \u2019")).toBe("'it''s \u2019\u2019'")
    })

    it('refuses commands too long for a command line', () => {
        const long = { program: 'git', arguments: ['x'.repeat(33_000)] }
        expect(windowsInvocation([long], false)).toBeNull()
    })

    it.runIf(process.platform === 'win32').each([1, 2])(
        'gives git each value as it is, with %i commands at a time',
        async (commandsAtATime) => {
            const folder = mkdtempSync(join(tmpdir(), 'gitlantern-quoting-'))
            const file = join(folder, 'config')
            try {
                for (let start = 0; start < AWKWARD_VALUES.length; start += commandsAtATime) {
                    const commands = AWKWARD_VALUES.slice(start, start + commandsAtATime).map(
                        (value, index) => ({
                            program: testGitPath(),
                            arguments: ['config', '--file', file, `test.value${start + index}`, value]
                        })
                    )
                    // Without approval asked for, so that no prompt opens.
                    expect(startScript(false)).not.toContain('runas')
                    const invocation = windowsInvocation(commands, false)!
                    const outcome = await runPromptingProgram(
                        windowsPowerShellPath(),
                        invocation.programArguments,
                        invocation.environment
                    )
                    expect(windowsResult(outcome)).toMatchObject({ kind: 'ran', exitCode: 0 })
                }
                for (const [index, value] of AWKWARD_VALUES.entries()) {
                    const saved = execFileSync(
                        testGitPath(),
                        ['config', '--file', file, '-z', `test.value${index}`],
                        { encoding: 'utf8' }
                    )
                    expect(saved).toBe(`${value}\0`)
                }
            } finally {
                rmSync(folder, { recursive: true, force: true })
            }
        },
        60_000
    )
})

describe('the outcome of an exit code', () => {
    it.each([
        [1223, 'declined'],
        [9001, 'unavailable'],
        [undefined, 'unavailable'],
        [0, 'ran'],
        [5, 'ran']
    ])('on Windows, %s is %s', (exitCode, kind) => {
        expect(windowsResult({ exitCode, errorOutput: '' }).kind).toBe(kind)
    })

    it.each([
        [126, 'declined'],
        [127, 'unavailable'],
        [undefined, 'unavailable'],
        [0, 'ran'],
        [255, 'ran']
    ])('on Linux, %s is %s', (exitCode, kind) => {
        expect(linuxResult({ exitCode, errorOutput: '' }).kind).toBe(kind)
    })

    it('on macOS, reads the error number that ends the message', () => {
        const failure = (errorOutput: string): unknown => macosResult({ exitCode: 1, errorOutput })

        expect(failure('execution error: User canceled. (-128)')).toEqual({ kind: 'declined' })
        expect(failure('execution error: error: no such section (5)')).toMatchObject({ exitCode: 5 })
        expect(macosResult({ exitCode: undefined, errorOutput: '' })).toEqual({ kind: 'unavailable' })
    })
})

describe('needsAdministrator', () => {
    it('says so for a missing file on Windows, and checks the folder elsewhere', async () => {
        const missingFile = join(tmpdir(), 'gitlantern-no-such-file')

        expect(await needsAdministrator(missingFile, 'win32')).toBe(true)
        expect(await needsAdministrator(missingFile, 'linux')).toBe(false)
    })
})
