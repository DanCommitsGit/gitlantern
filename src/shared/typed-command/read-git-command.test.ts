import { describe, expect, it } from 'vitest'
import { readGitCommand } from './read-git-command'

describe('readGitCommand', () => {
    it.each([
        ['-C folder -c a.b=c status -s', ['-C', 'folder', '-c', 'a.b=c'], 'status', ['-s']],
        ['--git-dir x --work-tree=y log', ['--git-dir', 'x', '--work-tree=y'], 'log', []],
        [
            '--namespace n --config-env a=B --attr-source HEAD log',
            ['--namespace', 'n', '--config-env', 'a=B', '--attr-source', 'HEAD'],
            'log',
            []
        ],
        [
            '--no-pager -p -P --literal-pathspecs --exec-path diff',
            ['--no-pager', '-p', '-P', '--literal-pathspecs', '--exec-path'],
            'diff',
            []
        ],
        ['--version', ['--version'], null, []],
        ['', [], null, []]
    ])('reads %s', (text, options, subcommand, subcommandArguments) => {
        const words = text ? text.split(' ') : []
        expect(readGitCommand(words)).toEqual({ options, subcommand, subcommandArguments })
    })
})
