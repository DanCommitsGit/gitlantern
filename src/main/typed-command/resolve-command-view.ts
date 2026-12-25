import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { commandView, logView, type CommandView } from '../../shared/typed-command/command-view'
import { readLogArguments } from '../../shared/typed-command/read-log-arguments'
import { readTypedCommand } from '../../shared/typed-command/read-typed-command'
import { repositoryFileOf } from '../../shared/typed-command/repository-file'
import { SCOPE_ARGUMENTS } from '../git/commit-log'
import { runGit, type GitRepository } from '../git/run-git'

/** What git prints, or null when it fails. */
async function ask(repository: GitRepository, gitArguments: string[]): Promise<string | null> {
    const result = await runGit({ ...repository, gitArguments: ['--no-optional-locks', ...gitArguments] })
    return result.exitCode === 0 ? result.stdout.toString() : null
}

/** The path as git lists it, when it names one file git tracks. */
async function trackedFile(repository: GitRepository, typedPath: string): Promise<string | null> {
    const path = repositoryFileOf(typedPath)
    if (path === null) return null
    const listed = await ask(repository, ['--literal-pathspecs', 'ls-files', '-z', '--', path])
    return listed === `${path}\0` ? path : null
}

/** Whether HEAD or any ref but the stash leads to the commit, so that History lists it. */
async function isListedInHistory(repository: GitRepository, commitHash: string): Promise<boolean> {
    const unreached = await ask(repository, [
        'rev-list',
        '--max-count=1',
        commitHash,
        '--not',
        ...SCOPE_ARGUMENTS['all-branches']
    ])
    return unreached === ''
}

async function commitView(repository: GitRepository, revision: string): Promise<CommandView | null> {
    // git show prints an annotated tag, a tree and a blob differently from a commit.
    if ((await ask(repository, ['cat-file', '-t', revision]))?.trim() !== 'commit') return null
    const named = await ask(repository, ['rev-parse', '--verify', '--end-of-options', `${revision}^{commit}`])
    const commitHash = named?.trim()
    if (!commitHash || !(await isListedInHistory(repository, commitHash))) return null
    return { kind: 'commit', revision: commitHash }
}

/** `view`, or a view with -- before the paths. git log reads a bare word as a path when it names no revision. */
async function withPathsMarked(
    repository: GitRepository,
    logArguments: string[],
    view: CommandView
): Promise<CommandView | null> {
    const operands = readLogArguments(logArguments)?.operands ?? []
    if (operands.length === 0) return view
    // Fails on a word that is neither, and then the list shows git's error.
    const printed = await ask(repository, ['rev-parse', '--no-revs', '--no-flags', ...operands])
    const paths = printed?.split('\n').filter((line) => line !== '') ?? []
    if (paths.length === 0) return view
    const firstPath = logArguments.length - paths.length
    // git refuses a flag after a path, so only paths at the end of the line are marked.
    if (!paths.every((path, index) => logArguments[firstPath + index] === path)) return view
    return logView([...logArguments.slice(0, firstPath), '--', ...paths])
}

/** The view that shows everything a typed line asks for, or null when git's text has to. */
export async function resolveCommandView(
    repository: GitRepository,
    text: string
): Promise<CommandView | null> {
    const typed = readTypedCommand(text, { platform: process.platform })
    if (typed.kind !== 'git') return null
    let view = commandView(typed)
    if (view === null) return null
    if (view.kind === 'clone') {
        // git reads a local path from the repository's folder, which the Clone dialog doesn't know.
        const localPath = resolve(repository.repositoryPath, view.url)
        return existsSync(localPath) ? { kind: 'clone', url: localPath } : view
    }
    if (view.kind === 'changes') {
        if (view.path === null) return view
        const path = repositoryFileOf(view.path)
        if (path === null) return null
        const cached = view.list === 'staged' ? ['--cached'] : []
        const listed = await ask(repository, [
            '--literal-pathspecs',
            'diff',
            ...cached,
            '--name-only',
            '-z',
            '--',
            path
        ])
        // Changes selects another file when the named one isn't in the list.
        return listed === `${path}\0` ? { ...view, path } : null
    }
    // History is empty until the first commit.
    if ((await ask(repository, ['rev-parse', '--verify', '--quiet', 'HEAD'])) === null) return null

    if (view.kind === 'commit') return commitView(repository, view.revision)
    if (view.kind === 'commits') {
        view = await withPathsMarked(repository, typed.commands[0].subcommandArguments, view)
    }
    if (view?.kind === 'blame') {
        const path = await trackedFile(repository, view.path)
        const isOnDisk = path !== null && existsSync(join(repository.repositoryPath, path))
        return isOnDisk ? { kind: 'blame', path } : null
    }
    if (view?.kind === 'file-history') {
        const path = await trackedFile(repository, view.path)
        return path === null ? null : { kind: 'file-history', path }
    }
    return view
}
