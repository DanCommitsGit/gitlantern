import { spawn } from 'node:child_process'
import {
    appendFileSync,
    existsSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { commandProblem } from '../../shared/rebase-command'
import { whileGroupingCommands } from './command-groups'
import { includedGit } from './included-git'
import {
    commandEnvironment,
    commandLine,
    commandOfLine,
    readCommandRun,
    stopCommand,
    withShownCommands
} from './rebase-command'
import { runGit, type Git } from './run-git'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

beforeAll(isolateGitEnvironment)

let repository: TestRepository
let folder: string
let worktreePath: string | undefined

function setUp(): void {
    repository = createTestRepository()
    folder = realpathSync.native(mkdtempSync(join(tmpdir(), 'gitlantern command files ')))
    for (const name of ['first', 'second']) {
        repository.writeFile(name, name)
        repository.git('add', '-A')
        repository.git('commit', '-qm', name)
    }
}

/** Starts a rebase of the last commit that runs `commands` after it. */
function rebase(
    git: Git,
    commands: string[],
    path = repository.path,
    settings: string[] = [],
    { isGrouping = true } = {}
): { result: ReturnType<typeof runGit>; doneFile: string } {
    const gitFolder = repository.git('-C', path, 'rev-parse', '--absolute-git-dir').trim()
    const doneFile = join(gitFolder, 'rebase-merge', 'done')
    const list = join(folder, 'list').replaceAll('\\', '/')
    const lines = commands.map((command) => `exec ${commandLine(command)}`)
    writeFileSync(list, [`pick ${repository.git('rev-parse', 'HEAD').trim()}`, ...lines, ''].join('\n'))
    const run = (): ReturnType<typeof runGit> =>
        runGit({
            ...git,
            repositoryPath: path,
            gitArguments: [...settings, 'rebase', '-i', 'HEAD~1'],
            environment: { GIT_SEQUENCE_EDITOR: `cp "${list}"`, ...commandEnvironment(folder, doneFile) }
        })
    const result = isGrouping ? whileGroupingCommands(folder, run) : run()
    return { result, doneFile }
}

async function waitFor(condition: () => boolean): Promise<void> {
    while (!condition()) await new Promise((resolve) => setTimeout(resolve, 50))
}

function sizeOf(filePath: string): number {
    try {
        return readFileSync(filePath).length
    } catch {
        return 0
    }
}

/**
 * Writes `name.js` in the repository, a script that runs `more` and then adds to a file until it ends. Returns that
 * file's path.
 */
function writeBeatingScript(name: string, more = ''): string {
    const beats = join(repository.path, `${name}.beats`).replaceAll('\\', '/')
    repository.writeFile(
        `${name}.js`,
        `${more}\nsetInterval(() => require('fs').appendFileSync('${beats}', '.'), 50)\nsetTimeout(() => process.exit(), 20000)`
    )
    return beats
}

/** JavaScript that starts `name.js`. */
function starting(name: string, { detached = false } = {}): string {
    return `require('child_process').spawn(process.execPath, ['${name}.js'], { stdio: 'ignore', detached: ${detached} })`
}

async function expectNoMoreBeats(beatFiles: string[]): Promise<void> {
    const sizes = beatFiles.map(sizeOf)
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect(beatFiles.map(sizeOf)).toEqual(sizes)
}

describe('withShownCommands', () => {
    it('writes each command git quotes as it was chosen, and leaves the rest', () => {
        const command = `echo "it's done"`
        const line = commandLine(command)
        const printed = `Executing: ${line}\nhint:     exec ${line}\nExecuting: make`

        expect(withShownCommands(printed)).toBe(
            `Executing: ${command}\nhint:     exec ${command}\nExecuting: make`
        )
    })
})

describe('commandProblem', () => {
    it('takes one line of text', () => {
        expect(commandProblem('npm test')).toBeNull()
        expect(commandProblem('  ')).toBe('empty')
        expect(commandProblem('npm test\nnpm run lint')).toBe('several-lines')
    })
})

describe('commandOfLine', () => {
    it('gives back the command, and null for a line GitLantern did not write', () => {
        const command = `echo "it's" '\\n' # done`

        expect(commandOfLine(commandLine(command))).toBe(command)
        expect(commandOfLine(command)).toBeNull()
    })
})

describe.each([
    ['the installed git', async (): Promise<Git> => ({ gitPath: testGitPath() })],
    ['the included git', (): Promise<Git> => includedGit(null)]
])('a command run by %s', (_name, findGit) => {
    afterEach(() => {
        const options = { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }
        if (worktreePath !== undefined) rmSync(worktreePath, options)
        worktreePath = undefined
        rmSync(folder, options)
        repository.remove()
    })

    it("keeps the last command's output and exit code", async () => {
        setUp()
        const { result, doneFile } = rebase(await findGit(), ['echo one', `echo "it's two" >&2; exit 3`])

        expect((await result).exitCode).not.toBe(0)
        expect(await readCommandRun(folder, doneFile)).toEqual({
            output: "it's two\n",
            exitCode: 3,
            wasStopped: false
        })
    })

    it('tells a command that succeeded but left changes from one that failed', async () => {
        setUp()
        const { result, doneFile } = rebase(await findGit(), ['echo changed >first'])

        expect((await result).exitCode).not.toBe(0)
        expect((await readCommandRun(folder, doneFile))?.exitCode).toBe(0)
    })

    it('reports a syntax error as the failure of the command', async () => {
        setUp()
        const { result, doneFile } = rebase(await findGit(), ['echo )'])
        await result

        const run = await readCommandRun(folder, doneFile)
        // After a syntax error, sh exits with 1 on macOS and 2 elsewhere.
        expect(run?.exitCode).toBe(process.platform === 'darwin' ? 1 : 2)
        expect(run?.output).toMatch(/syntax error/i)
    })

    it('finds its repository from the folder it is in, in a linked worktree too', async () => {
        setUp()
        worktreePath = `${repository.path}-linked`
        repository.git('worktree', 'add', '-q', worktreePath, '-b', 'linked')
        const { result, doneFile } = rebase(
            await findGit(),
            ['echo ${GIT_DIR-unset} $GIT_EDITOR; false'],
            worktreePath
        )

        await result
        expect((await readCommandRun(folder, doneFile))?.output).toBe('unset false\n')
    })

    it('says nothing about a command that ran since outside GitLantern', async () => {
        setUp()
        const { result, doneFile } = rebase(await findGit(), ['false'])
        await result

        appendFileSync(doneFile, 'exec true\n')

        expect(await readCommandRun(folder, doneFile)).toBeNull()
    })

    it('still has the output once the rebase has finished', async () => {
        setUp()
        const { result, doneFile } = rebase(await findGit(), ['echo passed'])

        expect((await result).exitCode).toBe(0)
        expect(await readCommandRun(folder, doneFile)).toEqual({
            output: 'passed\n',
            exitCode: 0,
            wasStopped: false
        })
    })

    it('reads the run again when git reruns a failed command', async () => {
        setUp()
        const git = await findGit()
        const settings = ['-c', 'rebase.rescheduleFailedExec=true']
        const { result, doneFile } = rebase(git, ['echo run >>runs; exit 3'], repository.path, settings)
        await result
        expect((await readCommandRun(folder, doneFile))?.exitCode).toBe(3)

        await runGit({
            ...git,
            repositoryPath: repository.path,
            gitArguments: [...settings, 'rebase', '--continue'],
            environment: commandEnvironment(folder, doneFile)
        })

        expect(readFileSync(join(repository.path, 'runs'), 'utf8')).toBe('run\nrun\n')
        expect((await readCommandRun(folder, doneFile))?.exitCode).toBe(3)
    })

    it('has nothing to stop after a command that replaced its shell', async () => {
        setUp()
        const git = await findGit()
        const { result, doneFile } = rebase(git, ['exec true'])
        await result

        expect((await readCommandRun(folder, doneFile))?.exitCode).toBeNull()
        expect(await stopCommand(git, folder, doneFile)).toBe(false)
    })

    it('stops the command and everything it started', async () => {
        setUp()
        const beats = join(repository.path, 'beats').replaceAll('\\', '/')
        repository.writeFile(
            'grandchild.js',
            `setInterval(() => require('fs').appendFileSync('${beats}', '.'), 50)\nsetTimeout(() => process.exit(), 20000)`
        )
        repository.writeFile(
            'child.js',
            "require('child_process').spawn(process.execPath, ['grandchild.js'], { stdio: 'inherit' })"
        )
        const git = await findGit()
        // A shell that replaces itself, as npm's script does, loses the parent link Windows keeps.
        const { result, doneFile } = rebase(git, ['sh -c "exec node child.js"'])
        await waitFor(() => sizeOf(beats) > 0)

        expect(await stopCommand(git, folder, doneFile)).toBe(true)

        expect((await result).exitCode).not.toBe(0)
        const beatsAtStop = sizeOf(beats)
        await new Promise((resolve) => setTimeout(resolve, 500))
        expect(sizeOf(beats)).toBe(beatsAtStop)
        expect(await readCommandRun(folder, doneFile)).toMatchObject({ exitCode: null, wasStopped: true })
    })

    it.runIf(process.platform === 'win32')(
        'stops detached programs and ones whose starter has ended, and no program the command did not start',
        async () => {
            setUp()
            const detached = writeBeatingScript('detached')
            const orphan = writeBeatingScript('orphan')
            repository.writeFile('starter.js', `${starting('orphan', { detached: true })}.unref()`)
            const starterEnded = join(repository.path, 'starter-ended').replaceAll('\\', '/')
            const child = writeBeatingScript(
                'child',
                `${starting('detached', { detached: true })}\n${starting('starter')}.on('exit', () => require('fs').writeFileSync('${starterEnded}', ''))`
            )
            const unrelated = writeBeatingScript('unrelated')
            const git = await findGit()
            const unrelatedProcess = spawn(process.execPath, ['unrelated.js'], { cwd: repository.path })
            try {
                const { result, doneFile } = rebase(git, ['node child.js'])
                const started = [child, detached, orphan]
                await waitFor(
                    () =>
                        existsSync(starterEnded) &&
                        [...started, unrelated].every((beats) => sizeOf(beats) > 0)
                )

                expect(await stopCommand(git, folder, doneFile)).toBe(true)

                expect((await result).exitCode).not.toBe(0)
                await expectNoMoreBeats(started)
                const unrelatedSize = sizeOf(unrelated)
                await waitFor(() => sizeOf(unrelated) > unrelatedSize)
                expect(await readCommandRun(folder, doneFile)).toMatchObject({ wasStopped: true })
            } finally {
                const ended = new Promise((resolve) => unrelatedProcess.once('exit', resolve))
                if (unrelatedProcess.kill()) await ended
            }
        }
    )

    it.each(['exec node child.js', 'exec sh -c "node child.js; true"'])('stops `%s`', async (command) => {
        setUp()
        const child = writeBeatingScript('child')
        const git = await findGit()
        const { result, doneFile } = rebase(git, [command])
        await waitFor(() => sizeOf(child) > 0)

        expect(await stopCommand(git, folder, doneFile)).toBe(true)

        expect((await result).exitCode).not.toBe(0)
        await expectNoMoreBeats([child])
    })

    it('stops a command that has no job', async () => {
        setUp()
        const child = writeBeatingScript('child')
        const git = await findGit()
        const { result, doneFile } = rebase(git, ['node child.js'], repository.path, [], {
            isGrouping: false
        })
        await waitFor(() => sizeOf(child) > 0)

        expect(await stopCommand(git, folder, doneFile)).toBe(true)

        expect((await result).exitCode).not.toBe(0)
        await expectNoMoreBeats([child])
    })

    it.runIf(process.platform === 'win32')('runs the command when no job is ever made', async () => {
        setUp()
        const groupingFile = join(folder, 'command-grouping')
        writeFileSync(groupingFile, '')
        const git = await findGit()
        const { result, doneFile } = rebase(git, ['echo ran'], repository.path, [], { isGrouping: false })

        const { exitCode, stderr } = await result
        expect(exitCode).toBe(0)
        expect(stderr.toString()).not.toMatch(/command-grouped|sleep/)
        expect((await readCommandRun(folder, doneFile))?.output).toBe('ran\n')
        expect(existsSync(groupingFile)).toBe(false)
    })
})
