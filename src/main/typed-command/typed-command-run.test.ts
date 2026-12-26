import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { includedGit } from '../git/included-git'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from '../git/test-repository'
import { start } from './test-typed-command'

let repository: TestRepository

beforeAll(() => {
    isolateGitEnvironment()
    repository = createTestRepository()
    repository.writeFile('notes.txt', 'one\n')
    repository.git('add', '-A')
    repository.git('commit', '-qm', 'first')
})

afterAll(() => repository.remove())

const finish = (command: string | string[]): ReturnType<typeof start>['finished'] =>
    start(repository.path, command).finished

describe('running a command', () => {
    it('gives the exit code of git, and of the shell text', async () => {
        expect(await finish(['rev-parse', '--verify', '-q', 'missing'])).toMatchObject({
            exitCode: 1,
            isRunning: false,
            wasStopped: false,
            waitsFor: null
        })
        expect(await finish('git rev-parse --verify -q missing')).toMatchObject({ exitCode: 1 })
        expect(await finish('git log --format=%s | cat && echo after')).toMatchObject({
            exitCode: 0,
            output: 'first\nafter\n'
        })
        expect(await finish('git rev-parse HEAD >/dev/null; exit 7')).toMatchObject({ exitCode: 7 })
    })

    it.each(['echo kept # a comment', 'echo kept\n', 'echo kept #\\', "echo 'kept'"])(
        'runs the shell text %j',
        async (text) => {
            expect(await finish(text)).toMatchObject({ exitCode: 0, output: 'kept\n' })
        }
    )

    it('reports a shell error without the text GitLantern adds', async () => {
        const { exitCode, output } = await finish('nosuchprogram')

        expect(exitCode).toBe(127)
        expect(output).toContain('nosuchprogram')
        expect(output).not.toContain('GIT_DIR')
    })

    it('passes quotes and accented letters through', async () => {
        const message = `l'été "déjà" $HOME`

        await finish(['commit', '-q', '--allow-empty', '-m', message])

        expect(repository.git('log', '-1', '--format=%s').trim()).toBe(message)
        expect((await finish(`printf '%s\\n' "l'été déjà"`)).output).toBe("l'été déjà\n")
    })

    it.each([
        // On Windows, textForShell doubles the backslash so sh keeps it. Elsewhere sh drops it.
        ['git log -1 --format=%x41a\\b | cat', process.platform === 'win32' ? 'Aa\\b\n' : 'Aab\n'],
        [`git -c test.path="C:\\x\\y" config test.path`, 'C:\\x\\y\n'],
        [`git -c test.quote="a'b c" config test.quote`, "a'b c\n"],
        [`git -c test.quote='b "c" d' config test.quote`, 'b "c" d\n'],
        ["sh -c 'exit 3'; echo $?", '3\n']
    ])('passes %j to git as typed', async (text, output) => {
        expect(await finish(text)).toMatchObject({ exitCode: 0, output })
    })

    it('exits with the code the text exits with', async () => {
        expect(await finish('exit 3')).toMatchObject({ exitCode: 3 })
    })

    it('hides the variable that holds the text from the programs the text starts', async () => {
        const { output } = await finish(`sh -c 'echo "\${GITLANTERN_TYPED_TEXT-unset}"'`)

        expect(output).toBe('unset\n')
    })

    it('gives the input to a command in the text', async () => {
        const run = start(repository.path, 'cat | cat', { readsInput: true })

        run.answer('typed')
        run.endInput()

        expect((await run.finished).output).toBe('typed\ntyped\n')
    })

    it('runs shell text in a linked worktree without the variables git sets there', async () => {
        const path = join(repository.path, '..', `${repository.path.split(/[\\/]/).at(-1)}-linked`)
        repository.git('worktree', 'add', '-q', '-b', 'linked', path)
        try {
            const { output } = await start(
                path,
                'echo "${GIT_DIR-unset} ${GIT_WORK_TREE-unset} ${GIT_PREFIX-unset}"; git branch --show-current'
            ).finished

            expect(output).toBe('unset unset unset\nlinked\n')
        } finally {
            rmSync(path, { recursive: true, force: true, maxRetries: 5 })
            repository.git('worktree', 'prune')
        }
    })

    it('runs shell text with the included git', async () => {
        const git = await includedGit(null)
        const run = start(repository.path, 'git rev-parse --is-inside-work-tree | cat', {
            repository: { ...git, repositoryPath: repository.path }
        })

        expect(await run.finished).toMatchObject({ exitCode: 0, output: 'true\n' })
    })

    it('keeps the safety settings in the text, without the alias it runs through', async () => {
        repository.git('init', '-q', '--bare', 'embedded.git')
        try {
            const { output } = await finish('git -C embedded.git log | cat; git config --list')

            expect(output).toContain('safe.bareRepository')
            expect(output).toContain('cannot use bare repository')
            expect(output).toContain('safe.barerepository=explicit')
            expect(output).not.toContain('gitlantern-typed')
        } finally {
            rmSync(join(repository.path, 'embedded.git'), { recursive: true, force: true, maxRetries: 5 })
        }
    })

    it('keeps colors, drops other escape codes and hides URL passwords', async () => {
        const state = await finish(
            "printf '\\033[31mred\\033[m\\033[K\\n'; echo https://me:secret@example.com/repo >&2"
        )

        expect(state.output).toBe('\x1b[31mred\x1b[m\nhttps://***@example.com/repo\n')
        expect(state.text).not.toContain('secret')
    })

    it('joins a character and an escape code that arrive in pieces', async () => {
        const { output } = await finish(
            "printf '\\303'; sleep 0.3; printf '\\251\\033['; sleep 0.3; printf 'Kdone'"
        )

        expect(output).toBe('édone')
    })

    it('shows the last state of a progress line', async () => {
        const { output } = await finish("printf '10%%\\r50%%\\r'; sleep 0.2; printf '100%%\\r\\ndone\\n'")

        expect(output).toBe('100%\ndone\n')
    })

    it('does not wait for a program that keeps the output open', async () => {
        const started = Date.now()

        expect(await finish('echo left; sleep 8 &')).toMatchObject({ exitCode: 0, output: 'left\n' })
        expect(Date.now() - started).toBeLessThan(6000)
    })

    it('rejects when git cannot be started', async () => {
        const gitPath = join(repository.path, 'no-git.exe')
        const run = start(repository.path, ['status'], {
            repository: { gitPath, repositoryPath: repository.path }
        })

        await expect(run.finished).rejects.toThrow(/no-git/)
        expect(run.state.isRunning).toBe(false)
    })
})

describe('a command too long for Windows', () => {
    it.runIf(process.platform === 'win32')('is rejected', async () => {
        const run = start(repository.path, ['commit', '--allow-empty', '-m', 'x'.repeat(40_000)])

        await expect(run.finished).rejects.toThrow("Git couldn't be started")
    })
})

describe('input', () => {
    it('answers the prompts of add -p', async () => {
        repository.writeFile('notes.txt', 'two\n')
        const run = start(repository.path, ['add', '-p'])

        await expect.poll(() => run.state.waitsFor, { timeout: 10_000 }).toBe('answer')
        expect(run.state.output).toMatch(/\? $/)
        run.answer('y')

        const state = await run.finished
        expect(state.output).toContain('? y\n')
        expect(state.waitsFor).toBeNull()
        expect(repository.git('diff', '--cached', '--name-only')).toBe('notes.txt\n')
        // Both do nothing once the command has ended.
        run.answer('n')
        run.endInput()
        expect(run.state.output).toBe(state.output)
    })

    it('takes answers typed ahead of their prompts, and keeps waiting until the command ends', async () => {
        const script = 'for n in 1 2 3; do printf "Pick $n? "; read answer; echo "got $answer"; sleep 1; done'
        const run = start(repository.path, script)

        await expect.poll(() => run.state.waitsFor, { timeout: 10_000 }).toBe('answer')
        run.answer('a')
        expect(run.state.waitsFor).toBe('answer')
        run.answer('b')
        run.answer('c')

        const state = await run.finished
        expect(state.output.match(/got ./g)).toEqual(['got a', 'got b', 'got c'])
        expect(state.waitsFor).toBeNull()
    })

    it.each([
        ['at once', false],
        ['once git is running', true]
    ])('passes input written %s to a command that reads it', async (_when, isRunningFirst) => {
        const run = start(repository.path, ['hash-object', '--stdin'], { readsInput: true })
        expect(run.state.waitsFor).toBe('input')
        if (isRunningFirst) await new Promise((resolve) => setTimeout(resolve, 500))

        run.answer('hello')
        run.endInput()
        expect(run.state.waitsFor).toBeNull()

        const state = await run.finished
        const blob = 'ce013625030ba8dba906f756967f9e9ca394464a'
        expect(state.output).toBe(`hello\n${blob}\n`)
    })
})

describe('passwords', () => {
    it.each([
        ['direct', ['credential', 'fill']],
        ['shell', 'git credential fill | cat']
    ])('are not shown when typed into a %s credential command', async (_kind, command) => {
        const run = start(repository.path, command, { readsInput: true })

        run.answer('protocol=https')
        run.answer('host=example.com')
        run.answer('username=me')
        run.answer('password=secret')
        expect(run.state.output).toBe('')
        run.endInput()

        expect((await run.finished).exitCode).toBe(0)
    })
})

describe('long output', () => {
    const limit = 512 * 1024

    it('keeps the start, and ends git there', async () => {
        const state = await start(repository.path, 'yes 123456789', { keep: 'start' }).finished

        expect(state).toMatchObject({ isCut: true, wasStopped: false, exitCode: 0 })
        expect(state.output.length).toBeLessThanOrEqual(limit)
        expect(state.output.length).toBeGreaterThan(limit - 10)
        expect(state.output.endsWith('123456789\n')).toBe(true)
    })

    it('keeps the end, from the start of a line', async () => {
        const state = await finish('yes 123456789 | head -n 200000; echo last')

        expect(state).toMatchObject({ isCut: true, exitCode: 0 })
        expect(state.output.length).toBeLessThanOrEqual(limit)
        expect(state.output.startsWith('123456789\n')).toBe(true)
        expect(state.output.endsWith('123456789\nlast\n')).toBe(true)
    })

    it.each(['start', 'end'] as const)('limits a single line when keeping the %s', async (keep) => {
        const state = await start(repository.path, "head -c 2000000 /dev/zero | tr '\\0' a", { keep })
            .finished

        expect(state).toMatchObject({ isCut: true, exitCode: 0 })
        expect(state.output).toHaveLength(limit)
    })

    it('reports changes while running and once at the end', async () => {
        const reported: boolean[] = []
        // Each echo waits for the report before it, so a busy computer can't merge two reports.
        const line =
            'until test -f started; do sleep 0.05; done; echo a; until test -f shown; do sleep 0.05; done; echo b'
        await start(repository.path, line, {
            onChange: (state) => {
                reported.push(state.isRunning)
                repository.writeFile('started', '')
                if (state.output.includes('a')) repository.writeFile('shown', '')
            }
        }).finished

        expect(reported.length).toBeGreaterThanOrEqual(3)
        expect(reported.filter((isRunning) => !isRunning)).toEqual([false])
        expect(reported.at(-1)).toBe(false)
    })
})
