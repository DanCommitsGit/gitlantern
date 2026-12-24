import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { beforeAll, describe, expect, it } from 'vitest'
import { createTestRepository, isolateGitEnvironment, testGitPath } from './test-repository'

const KILLED_WORKERS = 20
const GIT_PROCESSES_AT_ONCE = 4

// Stands in for a test worker: joins a job object, then keeps starting git until killed.
const WORKER_SCRIPT = `
    const { spawn } = await import('node:child_process')
    const [setupUrl, gitPath, repositoryPath] = process.argv.slice(1)
    await import(setupUrl)
    const startGit = () => spawn(gitPath, ['-C', repositoryPath, 'rev-parse', '--git-dir']).on('close', startGit)
    for (let i = 0; i < ${GIT_PROCESSES_AT_ONCE}; i++) startGit()
    process.send('ready')
`

function gitProcessIdsNaming(text: string): number[] {
    const script = `Get-CimInstance Win32_Process -Filter "Name='git.exe'" |
        Where-Object { $_.CommandLine -like '*${text}*' } | ForEach-Object ProcessId`
    const output = execFileSync('powershell.exe', ['-NoProfile', '-Command', script], { encoding: 'utf8' })
    return output.split(/\s+/).filter(Boolean).map(Number)
}

describe.runIf(process.platform === 'win32')("a test worker's job object", () => {
    beforeAll(() => {
        isolateGitEnvironment()
    })

    it('leaves no git behind when the worker is killed while starting git', async () => {
        const repository = createTestRepository()
        const setupUrl = pathToFileURL(join(import.meta.dirname, 'test-process-job.mts')).href
        try {
            for (let round = 0; round < KILLED_WORKERS; round++) {
                const worker = spawn(
                    process.execPath,
                    ['--input-type=module', '-e', WORKER_SCRIPT, setupUrl, testGitPath(), repository.path],
                    { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }
                )
                const exited = once(worker, 'exit')
                await once(worker, 'message')
                await sleep(100 + Math.random() * 200)
                worker.kill()
                await exited
            }
            await sleep(1000)

            expect(gitProcessIdsNaming(basename(repository.path))).toEqual([])
        } finally {
            for (const processId of gitProcessIdsNaming(basename(repository.path))) process.kill(processId)
            repository.remove()
        }
    })
})
