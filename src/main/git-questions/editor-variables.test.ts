import { execFile } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { setupEnvironment } from 'dugite'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from '../git/test-repository'
import { Asker } from './asker'
import { writeAskpassScript } from './askpass-script'
import { QuestionServer } from './question-server'

const run = promisify(execFile)

describe("git's editor", () => {
    const questionServer = new QuestionServer()
    let scriptFolder: string
    let scriptPath: string
    let repository: TestRepository
    let edited: string[]
    let isCancelling: boolean

    beforeAll(async () => {
        isolateGitEnvironment()
        // A folder with a space, a quote and an accent in its name, as a user's folder can have.
        scriptFolder = realpathSync.native(mkdtempSync(join(tmpdir(), "gitlantern o'brien é ")))
        scriptPath = await writeAskpassScript(scriptFolder)
    })

    afterAll(async () => {
        await questionServer.close()
        rmSync(scriptFolder, { recursive: true, force: true, maxRetries: 5 })
    })

    beforeEach(() => {
        edited = []
        isCancelling = false
        repository = createTestRepository()
        repository.git('commit', '-q', '--allow-empty', '-m', 'Start')
    })

    afterEach(() => repository.remove())

    describe.each(['installed', 'included'])('with the %s git', (source) => {
        // Resolves with what git printed.
        async function git(...gitArguments: string[]): Promise<string> {
            const asker = new Asker({
                server: questionServer,
                scriptPath: async () => scriptPath,
                askUser: async () => null
            })
            return asker.runAsking(
                { gitPath: testGitPath(), repositoryPath: repository.path },
                {
                    editFile: async (path) => {
                        edited.push(path.split(/[\\/]/).at(-1)!)
                        return !isCancelling
                    }
                },
                async (environment) => {
                    const variables = { ...process.env, ...environment }
                    const { gitLocation, env } =
                        source === 'included'
                            ? setupEnvironment(variables as Record<string, string>)
                            : { gitLocation: testGitPath(), env: variables }
                    const options = { cwd: repository.path, env }
                    return run(gitLocation, gitArguments, options).then(
                        ({ stderr }) => stderr,
                        ({ stderr }: { stderr: string }) => stderr
                    )
                }
            )
        }

        it('asks GitLantern for the file', async () => {
            await git('commit', '--allow-empty')

            expect(edited).toEqual(['COMMIT_EDITMSG'])
        })

        it('has a short name when an edit is cancelled', async () => {
            isCancelling = true
            const output = await git('commit', '--allow-empty')

            expect(output).toMatch(/problem with the editor '"\$GITLANTERN_EDITOR"'/)
            expect(output).not.toContain('askpass')
        })

        it('asks too for a git that an alias or a hook starts', async () => {
            repository.git('config', 'alias.again', '!git tag -a from-alias')
            await git('again')
            repository.writeExecutable(
                '.git/hooks/post-checkout',
                '#!/bin/sh\ngit branch --edit-description\n'
            )
            await git('switch', '-c', 'hooked')

            expect(edited).toEqual(['TAG_EDITMSG', 'EDIT_DESCRIPTION'])
        })
    })
})
