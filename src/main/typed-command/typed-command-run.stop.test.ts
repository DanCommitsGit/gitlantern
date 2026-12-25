import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from '../git/test-repository'
import { processesWith, type NamedProcess } from './test-processes-named'
import { start } from './test-typed-command'

let repository: TestRepository

beforeAll(() => {
    isolateGitEnvironment()
    repository = createTestRepository()
    for (const message of ['first', 'second']) {
        repository.git('commit', '-q', '--allow-empty', '-m', message)
    }
})

afterAll(() => repository.remove())

// How long each test's `sleep` lasts, which also finds its processes.
const uniqueSeconds = (): string => `${30 + Math.floor(Math.random() * 30)}.${Date.now()}`

const sleeping = (processes: NamedProcess[]): NamedProcess[] =>
    processes.filter((found) => /(^|[\\/])sleep(\.exe)?$/.test(found.name))

describe('stop', () => {
    it.each([
        ['a program inside a pipe', (seconds: string) => `sleep ${seconds} | cat`],
        ['a command of a rebase', (seconds: string) => ['rebase', '-x', `sleep ${seconds}`, 'HEAD~1']]
    ])('leaves nothing running of %s', async (_case, command) => {
        const seconds = uniqueSeconds()
        const run = start(repository.path, command(seconds))
        try {
            await expect
                .poll(() => sleeping(processesWith(seconds)).length, { timeout: 15_000 })
                .toBeGreaterThan(0)

            run.stop()

            expect(await run.finished).toMatchObject({
                wasStopped: true,
                exitCode: null,
                isRunning: false
            })
            await expect.poll(() => processesWith(seconds), { timeout: 10_000 }).toEqual([])
        } finally {
            run.stop()
            for (const { processId } of processesWith(seconds)) {
                try {
                    process.kill(processId)
                } catch {
                    // The process has already ended.
                }
            }
            if (Array.isArray(command(seconds))) repository.git('rebase', '--abort')
        }
    })

    it('keeps git from starting when called at once', async () => {
        const run = start(repository.path, ['commit', '--allow-empty', '-m', 'never made'])

        run.stop()

        expect(await run.finished).toMatchObject({ wasStopped: true, exitCode: null })
        expect(repository.git('log', '-1', '--format=%s').trim()).toBe('second')
    })
})
