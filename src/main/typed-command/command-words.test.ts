import { spawnSync } from 'node:child_process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { COMMON_FLAGS, SUBCOMMAND_DESCRIPTIONS } from '../../shared/typed-command/command-words'
import { includedGit } from '../git/included-git'
import type { Git } from '../git/run-git'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from '../git/test-repository'

let git: Git
let repository: TestRepository

beforeAll(async () => {
    isolateGitEnvironment()
    git = await includedGit(null)
    repository = createTestRepository()
    repository.writeFile('a.txt', 'a\n')
    repository.git('add', 'a.txt')
    repository.git('commit', '-q', '-m', 'first')
})

afterAll(() => repository.remove())

function run(gitArguments: string[]): { exitCode: number | null; output: string } {
    const result = spawnSync(git.gitPath, ['-C', repository.path, ...gitArguments], {
        encoding: 'utf8',
        env: { ...process.env, ...git.gitEnvironment },
        input: ''
    })
    return { exitCode: result.status, output: `${result.stdout}${result.stderr}` }
}

// These print history or differences, and `-h` leaves out most of their flags.
const READ_ONLY_COMMANDS = ['log', 'show', 'diff']

function isInHelp(help: string, flag: string): boolean {
    const name = flag.replace(/=$/, '')
    // -vv is -v given twice.
    const spellings = [name === '-vv' ? '-v' : name]
    if (name.startsWith('--no-')) spellings.push(`--[no-]${name.slice(5)}`)
    else if (name.startsWith('--')) spellings.push(`--[no-]${name.slice(2)}`)
    return spellings.some((spelling) =>
        new RegExp(`(^|[\\s[|(,])${spelling.replace(/[[\]]/g, '\\$&')}(?![\\w-])`, 'm').test(help)
    )
}

const FLAG_VALUES: Record<string, string> = { '--since=': '2020-01-01', '--max-count=': '1' }

describe('the common flags', () => {
    it.each(Object.entries(COMMON_FLAGS))('of git %s exist in the included git', (key, flags) => {
        const help = run([...key.split(' '), '-h']).output
        const missing = flags
            .map(({ flag }) => flag)
            .filter((flag) => {
                if (isInHelp(help, flag)) return false
                if (!READ_ONLY_COMMANDS.includes(key)) return true
                const argument = flag.endsWith('=') ? `${flag}${FLAG_VALUES[flag] ?? 'a'}` : flag
                const followArgument = flag === '--follow' ? ['a.txt'] : []
                return run([key, argument, '--', ...followArgument]).exitCode !== 0
            })

        expect(missing).toEqual([])
    })
})

describe('the subcommands', () => {
    it.each(Object.entries(SUBCOMMAND_DESCRIPTIONS))(
        'of git %s exist in the included git',
        (command, words) => {
            const help = run([command, '-h']).output
            const listed = run([command, '--git-completion-helper-all']).output.split(/\s+/)
            // `-h` of bisect and submodule names the subcommands, and the completion helper doesn't list them all.
            const missing = Object.keys(words).filter(
                (word) =>
                    !listed.includes(word) && !new RegExp(`(^|[\\s|([])${word}(?![\\w-])`, 'm').test(help)
            )

            expect(missing).toEqual([])
        }
    )
})
