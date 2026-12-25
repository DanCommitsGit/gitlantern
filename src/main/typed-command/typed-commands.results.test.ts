import { existsSync, readFileSync } from 'node:fs'
import { createServer, type AddressInfo, type Socket } from 'node:net'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { TypedCommandResult } from '../../shared/gitlantern-api'
import {
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    type TestRepository
} from '../git/test-repository'
import { enter, openTypedSession, typeCommand, untilOver, type TypedSession } from '../test-typed-session'

describe('entering a typed command', () => {
    let repository: TestRepository
    let remote: ReturnType<typeof createBareRemote>
    let other: TestRepository | null
    let typed: TypedSession

    const run = (
        text: string,
        confirmedQuestions: string[] = [],
        trustedFolders: string[] = []
    ): Promise<TypedCommandResult> =>
        typed.session.typedCommands.run(text, { confirmedQuestions, trustedFolders })

    async function question(text: string, confirmed: string[] = []): Promise<{ id: string; title: string }> {
        const result = await run(text, confirmed)
        if (result.kind !== 'question') throw new Error(`Asked nothing: ${JSON.stringify(result)}`)
        return result.question
    }

    // The remote gets a commit that this repository doesn't have on main.
    function divergeFromRemote(): void {
        repository.git('commit', '-q', '--allow-empty', '-m', 'Theirs')
        repository.git('push', '-q', 'origin', 'main')
        repository.git('reset', '-q', '--hard', 'HEAD~1')
        repository.git('commit', '-q', '--allow-empty', '-m', 'Mine')
    }

    beforeAll(() => isolateGitEnvironment())

    beforeEach(async () => {
        other = null
        repository = createTestRepository()
        remote = createBareRemote()
        repository.writeFile('notes.txt', 'start\n')
        repository.git('add', '.')
        repository.git('commit', '-qm', 'Start')
        repository.git('remote', 'add', 'origin', remote.path)
        repository.git('push', '-qu', 'origin', 'main')
        typed = await openTypedSession(repository)
    })

    afterEach(async () => {
        await typed.session.dispose()
        repository.remove()
        remote.remove()
        other?.remove()
    })

    it('says why a line is no git command', async () => {
        expect(await run('ls')).toEqual({ kind: 'problem', problem: 'not-git' })
        expect(await run('git commit -m "x')).toEqual({ kind: 'problem', problem: 'unfinished-quote' })
    })

    it('asks before starting another program, and starts nothing until confirmed', async () => {
        const marker = join(repository.path, 'marker')
        const line = 'git log -1 && touch marker'
        const asked = await question(line)

        expect(asked.title).toBe('Start touch?')
        expect(existsSync(marker)).toBe(false)
        expect((await run(line, [asked.id])).kind).toBe('started')
        await untilOver(typed.session)
        expect(existsSync(marker)).toBe(true)
    })

    it('asks about another loss before what a push overwrites, each on its own', async () => {
        divergeFromRemote()
        const line = 'git clean -fdx && git push --force'

        const clean = await question(line)
        expect(clean.title).toBe('Delete ignored files?')
        const push = await question(line, [clean.id])
        expect(push.title).toBe('Overwrite main on origin?')
        expect((await question(line, [push.id])).id).toBe(clean.id)
    })

    it('asks about another loss and then about a push the check says nothing about', async () => {
        const line = 'git clean -fdx && git push --force'

        const clean = await question(line)
        const push = await question(line, [clean.id])
        expect(push.title).toBe('Force push to origin?')
        expect((await question(line, [push.id])).id).toBe(clean.id)
    })

    it('asks before running an alias of the subsection form', async () => {
        repository.git('config', 'alias.Make-Marker.command', '!touch marker')

        expect((await question('git make-marker')).title).toBe('Run the make-marker alias?')
    })

    it('asks before running a shell alias', async () => {
        repository.git('config', 'alias.make-marker', '!touch marker')

        expect((await question('git make-marker')).title).toBe('Run the make-marker alias?')
        expect(existsSync(join(repository.path, 'marker'))).toBe(false)
    })

    it('checks a push before asking, and asks once', async () => {
        divergeFromRemote()
        const asked = await question('git push --force')

        expect(asked.title).toBe('Overwrite main on origin?')
        expect((await run('git push --force', [asked.id])).kind).toBe('started')
        expect((await untilOver(typed.session)).exitCode).toBe(0)
    })

    it('cancels a push check that waits for a remote, so the next command runs', async () => {
        const sockets: Socket[] = []
        // Accepts the connection and never answers.
        const server = createServer((socket) => sockets.push(socket.resume().on('error', () => {})))
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
        const { port } = server.address() as AddressInfo
        repository.git('remote', 'set-url', 'origin', `http://127.0.0.1:${port}/remote.git`)

        const pending = run('git push --force')
        await expect.poll(() => sockets.length, { timeout: 15_000 }).toBeGreaterThan(0)
        typed.session.typedCommands.cancelCheck()

        expect(await pending).toEqual({ kind: 'cancelled' })
        await typeCommand(typed.session, 'git status')
        await expect
            .poll(() => sockets.every((socket) => socket.readableEnded || socket.destroyed))
            .toBe(true)
        server.close()
    })

    it('asks the general question when the push check finds nothing', async () => {
        expect((await question('git push --force')).title).toBe('Force push to origin?')
    })

    it("checks a push for a remote's mirror setting", async () => {
        repository.git('push', '-q', 'origin', 'main:extra')
        repository.git('config', 'remote.origin.mirror', 'true')

        expect((await question('git push')).title).toContain('extra')
    })

    it('checks a push only once the program it starts is confirmed', async () => {
        divergeFromRemote()
        const marker = join(repository.path, 'marker')
        repository.writeExecutable(
            'receive.sh',
            `#!/bin/sh\necho x >> '${marker.replaceAll('\\', '/')}'\nexec git-receive-pack "$@"\n`
        )
        const script = join(repository.path, 'receive.sh').replaceAll('\\', '/')
        const line = `git push --force --receive-pack=${script} origin main`

        const start = await question(line)
        expect(existsSync(marker)).toBe(false)
        const push = await question(line, [start.id])
        expect(push.title).toBe('Overwrite main on origin?')
        expect(readFileSync(marker, 'utf8')).toBe('x\n')
        expect((await run(line, [start.id, push.id])).kind).toBe('started')
        await untilOver(typed.session)
    })

    it('asks nothing when the setting is off', async () => {
        await typed.session.dispose()
        typed = await openTypedSession(repository, { ask: false })
        divergeFromRemote()

        expect((await run('git push --force')).kind).toBe('started')
        await untilOver(typed.session)
    })

    it('asks before working in a repository with a hook, whatever the setting', async () => {
        await typed.session.dispose()
        typed = await openTypedSession(repository, { ask: false })
        other = createTestRepository()
        other.writeExecutable('.git/hooks/post-commit', '#!/bin/sh\n')
        const path = other.path.replaceAll('\\', '/')
        const line = `git -C "${path}" status`

        const result = await run(line)
        expect(result).toMatchObject({ kind: 'untrusted', programs: [{ kind: 'hook', name: 'post-commit' }] })
        const folder = (result as { folder: string }).folder
        expect((await run(line)).kind).toBe('untrusted')
        expect((await run(line, [], [folder])).kind).toBe('started')
        await untilOver(typed.session)
        expect(typed.store.get('trustedPrograms')[folder]).toBeDefined()
        expect((await run(`git --git-dir="${path}/.git" log`)).kind).toBe('started')
    })

    it('asks before git reads another repository through --git-dir alone', async () => {
        other = createTestRepository()
        other.writeExecutable('.git/hooks/post-commit', '#!/bin/sh\n')
        const gitFolder = `${other.path.replaceAll('\\', '/')}/.git`

        for (const line of [
            `git --git-dir="${gitFolder}" log`,
            `git --git-dir="${gitFolder}" --work-tree=. log`
        ]) {
            const result = await run(line)
            expect(result).toMatchObject({ kind: 'untrusted' })
            expect((result as { folder: string }).folder).toContain(other.path.split(/[\\/]/).at(-1))
        }
        expect(typed.store.get('trustedPrograms')).toEqual({})
    })

    it("checks a push for another repository's mirror setting", async () => {
        other = createTestRepository()
        other.git('commit', '-q', '--allow-empty', '-m', 'Start')
        other.git('push', '-q', remote.path, 'main:extra')
        other.git('push', '-qf', remote.path, 'main:extra2')
        other.git('remote', 'add', 'origin', remote.path)
        other.git('fetch', '-q', 'origin')
        other.git('config', 'remote.origin.mirror', 'true')
        const line = `git -C "${other.path.replaceAll('\\', '/')}" push origin`

        expect((await question(line)).title).toContain('main')
    })

    it('asks no trust question for a folder without a repository or one the shell names', async () => {
        for (const line of ['git -C missing status', 'git -C "$NOWHERE" status']) {
            expect((await enter(typed.session, line)).kind).toBe('started')
            await untilOver(typed.session)
        }
    })

    it('remembers lines, newest first and without repeats, and none that holds a secret', async () => {
        for (const line of [
            'git status',
            'git log -1',
            'git status',
            'git ls-remote https://me:token@localhost:1/repository',
            'git -c http.extraHeader="Authorization: token" log -1'
        ]) {
            await typeCommand(typed.session, line)
        }

        expect((await typed.session.typedCommands.readContext()).recentCommands).toEqual([
            'git status',
            'git log -1'
        ])
        expect(JSON.stringify([typed.records, typed.states])).not.toContain('me:token')
        expect(typed.records.at(-1)!.typedCommand).not.toContain('token')
    })

    it('records what ran for the command history', async () => {
        await typeCommand(typed.session, 'git log -1 --oneline')

        expect(typed.records).toEqual([
            expect.objectContaining({
                typedCommand: 'git log -1 --oneline',
                ranCommand: 'git log --color=always -1 --oneline',
                differsFromTyped: true,
                exitCode: 0,
                output: expect.stringContaining('Start')
            })
        ])
        expect(typed.records[0].output).not.toContain('\u001b')
        expect(typed.changeCount()).toBe(0)
    })

    it('has the window read the repository once, after a command that changes it', async () => {
        await typeCommand(typed.session, 'git commit --allow-empty -m Two')

        expect(typed.changeCount()).toBe(1)
        expect(typed.states.at(-1)).toMatchObject({ isRunning: false, onlyReads: false })
    })

    it('reports the end of a command that only reads, where finding nothing is no failure', async () => {
        await typeCommand(typed.session, 'git grep nowhere')
        await typeCommand(typed.session, 'git log nowhere')

        expect(typed.ended.map((command) => command.exitCode)).toEqual([0, 128])
        expect(typed.changeCount()).toBe(0)
    })

    it('reads the aliases and names a line is checked against', async () => {
        repository.git('config', 'alias.st', 'status -sb')
        const context = await typed.session.typedCommands.readContext()

        expect(context.aliases).toEqual({ st: 'status -sb' })
        expect(context.gitCommandNames).toContain('commit')
        expect(context).toMatchObject({ isBisecting: false, isColorOff: false })
    })
})
