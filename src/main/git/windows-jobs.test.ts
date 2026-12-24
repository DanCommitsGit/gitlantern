import { spawn } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { loadWindowsJobs } from './windows-jobs'

describe.runIf(process.platform === 'win32')('Windows jobs', () => {
    it('finds no job under an unused name', async () => {
        const jobs = (await loadWindowsJobs())!

        expect(jobs.has('Local\\GitLantern-test-unknown')).toBe(false)
        expect(jobs.end('Local\\GitLantern-test-unknown')).toBe(false)
    })

    it('ends a process it added, and refuses one that started after the given time', async () => {
        const jobs = (await loadWindowsJobs())!
        const beforeStart = Date.now() - 1000
        const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)'])
        const ended = new Promise((resolve) => child.once('exit', resolve))
        const jobName = `Local\\GitLantern-test-${child.pid}`
        try {
            expect(jobs.add(jobName, child.pid!, beforeStart)).toBe(false)
            expect(jobs.has(jobName)).toBe(false)

            expect(jobs.add(jobName, child.pid!, Date.now() + 1000)).toBe(true)
            expect(jobs.has(jobName)).toBe(true)
            expect(jobs.end(jobName)).toBe(true)
            await ended
        } finally {
            child.kill()
        }
    })
})
