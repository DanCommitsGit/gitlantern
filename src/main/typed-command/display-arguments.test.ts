import { execFileSync } from 'node:child_process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { includedGit } from '../git/included-git'
import type { Git } from '../git/run-git'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from '../git/test-repository'
import { forDisplay } from './display-arguments'

const shown = (command: string): string => forDisplay(command.split(' ')).gitArguments.join(' ')

describe('forDisplay', () => {
    it.each([
        ['log -3 -- file', 'log --color=always -3 -- file'],
        ['-C folder diff', '-C folder diff --color=always'],
        ['status -s', '-c color.status=always status -s'],
        ['stash list', 'stash list --color=always'],
        ['stash show -p', '-c color.diff=always stash show -p'],
        ['reflog', 'reflog --color=always'],
        ['reflog show main', 'reflog show --color=always main'],
        ['push origin', 'push --progress origin'],
        ['log -- -q', 'log --color=always -- -q'],
        ['shortlog', 'shortlog HEAD'],
        ['shortlog -sn -- file', 'shortlog -sn HEAD -- file'],
        ['-C folder shortlog --since yesterday -z', '-C folder shortlog --since yesterday -z HEAD']
    ])('adds to git %s', (command, expected) => {
        expect(shown(command)).toBe(expected)
        expect(forDisplay(command.split(' ')).isChanged).toBe(true)
    })

    it.each([
        'log --no-color',
        'diff --color-words',
        '-c color.ui=false log',
        'status --porcelain',
        'status -z',
        'diff --output=change.patch',
        'push -fq',
        'fetch --quiet',
        'clone --no-progress url',
        'stash',
        'reflog expire --all',
        'reflog exists main',
        'shortlog main',
        'shortlog -sn --all',
        'commit'
    ])('leaves git %s as typed', (command) => {
        expect(forDisplay(command.split(' '))).toEqual({
            gitArguments: command.split(' '),
            isChanged: false
        })
    })
})

describe('the added options', () => {
    let repository: TestRepository

    beforeAll(() => {
        isolateGitEnvironment()
        repository = createTestRepository()
        repository.writeFile('file', 'one\n')
        repository.git('add', '-A')
        repository.git('commit', '-qm', 'first')
        repository.writeFile('file', 'two\n')
        repository.git('stash', '-q')
        repository.writeFile('file', 'three\n')
        repository.git('init', '-q', '--bare', 'remote.git')
        repository.git('remote', 'add', 'origin', './remote.git')
    })

    afterAll(() => repository.remove())

    it.each([
        ['the installed git', async (): Promise<Git> => ({ gitPath: testGitPath() })],
        ['the included git', (): Promise<Git> => includedGit(null)]
    ])('are taken by %s', async (_name, findGit) => {
        const git = await findGit()
        const commands = [
            'log',
            'show',
            'diff',
            'branch',
            'status',
            'stash list',
            'stash show',
            'grep three',
            'reflog',
            'reflog show',
            'shortlog -sn',
            'push origin main',
            'fetch origin',
            'pull origin main',
            'clone remote.git clone'
        ]
        for (const command of commands) {
            const { gitArguments } = forDisplay(command.split(' '))
            expect(() =>
                execFileSync(git.gitPath, ['-C', repository.path, ...gitArguments], {
                    env: { ...process.env, ...git.gitEnvironment },
                    stdio: 'pipe'
                })
            ).not.toThrow()
        }
        execFileSync(testGitPath(), ['-C', repository.path, 'clean', '-qfdx', '-e', 'remote.git', '-ff'])
    })
})
