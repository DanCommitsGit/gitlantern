import { stashNameOf } from '../../shared/git-actions'
import type { CommandFlags, CommandName, SuggestionNames } from '../../shared/typed-command/suggestion-types'
import { withoutUrlCredentials } from '../../shared/url-credentials'
import { parseStatus } from '../git/repository-status'
import { runGit, type GitRepository } from '../git/run-git'
import { readStashes } from '../git/stashes'
import { documentedFlags, type UnlistedFlags } from './documented-flags'
import { readGitCommandDocs } from './git-command-docs'
import { readAliases } from './read-aliases'

const TIME_LIMIT_MILLISECONDS = 2000
// Only these commands list the flags of a subcommand without running it. `git bisect run` would run its argument.
const COMMANDS_WITH_SUBCOMMAND_FLAGS = ['notes', 'reflog', 'remote', 'sparse-checkout', 'stash', 'worktree']
// git's completion helper leaves out most of the options these take for choosing and showing commits.
const COMMANDS_WITH_UNLISTED_OPTIONS = ['log', 'shortlog', 'show']
const HELPER_OPTION = '--git-completion-helper-all'
const HELPER_WORD = /^(--[A-Za-z0-9][\w-]*=?|[a-z][a-z-]*)$/

/** git's output, or null when git fails or takes too long. `emptyExitCode` is an exit code that means no results. */
async function gitOutput(
    repository: GitRepository,
    gitArguments: string[],
    emptyExitCode = 0
): Promise<string | null> {
    try {
        const result = await runGit({
            ...repository,
            gitArguments,
            timeoutMilliseconds: TIME_LIMIT_MILLISECONDS
        })
        return result.exitCode === 0 || result.exitCode === emptyExitCode ? result.stdout.toString() : null
    } catch {
        return null
    }
}

async function orEmpty<Item>(reading: Promise<Item[]>): Promise<Item[]> {
    try {
        return await reading
    } catch {
        return []
    }
}

/** The names of the branches and tags, newest first. */
async function readRefNames(
    repository: GitRepository
): Promise<Pick<SuggestionNames, 'branches' | 'remoteBranches' | 'tags'>> {
    const output = await gitOutput(repository, [
        '--no-optional-locks',
        'for-each-ref',
        '--sort=-creatordate',
        '--format=%(refname)%00%(symref)',
        'refs/heads/',
        'refs/remotes/',
        'refs/tags/'
    ])
    // A symbolic ref such as refs/remotes/origin/HEAD has a target.
    const refNames = (output ?? '')
        .split('\n')
        .map((line) => line.split('\0'))
        .filter(([, symbolicTarget]) => symbolicTarget === '')
        .map(([refName]) => refName)
    const namesUnder = (prefix: string): string[] =>
        refNames
            .filter((refName) => refName.startsWith(prefix))
            .map((refName) => refName.slice(prefix.length))
    return {
        branches: namesUnder('refs/heads/'),
        remoteBranches: namesUnder('refs/remotes/'),
        tags: namesUnder('refs/tags/')
    }
}

export interface SuggestionSource {
    /** Every command and alias. */
    readCommands(repository: GitRepository): Promise<CommandName[]>
    /** The subcommands and flags of a command, or the flags of its subcommand. Empty for an alias. */
    readFlags(repository: GitRepository, command: string, subcommand?: string | null): Promise<CommandFlags>
    readNames(repository: GitRepository): Promise<SuggestionNames>
}

/** `docsPath` is resources/git-command-docs.json. */
export function createSuggestionSource(docsPath: string): SuggestionSource {
    const docs = readGitCommandDocs(docsPath)
    const aliasesOf = (repository: GitRepository): Promise<Map<string, string> | null> =>
        readAliases({ ...repository, timeoutMilliseconds: TIME_LIMIT_MILLISECONDS }).catch(() => null)
    // git's answers that don't depend on the repository, by git program and arguments.
    const keptAnswers = new Map<string, string>()

    async function keptOutput(repository: GitRepository, gitArguments: string[]): Promise<string | null> {
        const key = [repository.gitPath, ...gitArguments].join('\0')
        const kept = keptAnswers.get(key)
        if (kept !== undefined) return kept
        const output = await gitOutput(repository, gitArguments)
        if (output !== null) keptAnswers.set(key, output)
        return output
    }

    /**
     * The words git's completion helper prints for a command. git would run an alias or a program that isn't built
     * in, so only a built-in command that reads its options with git's own parser is asked. Null when the command
     * can't be asked, fails or prints something else.
     */
    async function helperWords(repository: GitRepository, commandWords: string[]): Promise<string[] | null> {
        const parsingCommands = await keptOutput(repository, ['--list-cmds=parseopt'])
        if (!parsingCommands?.split(/\s+/).includes(commandWords[0])) return null
        const output = await keptOutput(repository, [...commandWords, HELPER_OPTION])
        if (output === null) return null
        const words = output.split(/\s+/).filter((word) => word !== '' && word !== '--')
        // A command without the helper prints something else, such as the option itself.
        const isList = words.every((word) => HELPER_WORD.test(word) && word !== HELPER_OPTION)
        return isList ? words : null
    }

    return {
        async readCommands(repository) {
            const [output, aliases] = await Promise.all([
                gitOutput(repository, ['--list-cmds=main,others,alias,nohelpers']),
                aliasesOf(repository)
            ])
            const names = new Set((output ?? '').split('\n').filter((name) => name !== ''))
            return [...names].map((name) => {
                const expansion = aliases?.get(name.toLowerCase())
                return {
                    name,
                    description:
                        expansion === undefined
                            ? (docs?.commands[name]?.summary ?? '')
                            : withoutUrlCredentials(expansion),
                    isAlias: expansion !== undefined
                }
            })
        },

        async readFlags(repository, command, subcommand = null) {
            const nothing: CommandFlags = { subcommands: [], flags: [] }
            const aliases = await aliasesOf(repository)
            if (aliases === null || aliases.has(command.toLowerCase())) return nothing

            const commandWords = await helperWords(repository, [command])
            const subcommands = commandWords?.filter((word) => !word.startsWith('-')) ?? []
            let words = commandWords
            if (subcommand !== null) {
                // `git stash create` writes a commit whatever follows it.
                const canAsk =
                    COMMANDS_WITH_SUBCOMMAND_FLAGS.includes(command) &&
                    subcommands.includes(subcommand) &&
                    !(command === 'stash' && subcommand === 'create')
                words = canAsk ? await helperWords(repository, [command, subcommand]) : null
            }
            const options =
                docs && Object.hasOwn(docs.commands, command) ? docs.commands[command].options : []
            // A command's page covers all of its subcommands, and can be for a newer git than the one in use.
            let unlistedFlags: UnlistedFlags = 'short'
            if (words === null) unlistedFlags = 'all'
            else if (subcommand !== null || subcommands.length > 0) unlistedFlags = 'none'
            else if (COMMANDS_WITH_UNLISTED_OPTIONS.includes(command)) unlistedFlags = 'all'
            const gitFlags = words?.filter((word) => word.startsWith('-')) ?? []
            return { subcommands, flags: documentedFlags(gitFlags, options, unlistedFlags) }
        },

        async readNames(repository) {
            const limited = { ...repository, timeoutMilliseconds: TIME_LIMIT_MILLISECONDS }
            const [refNames, remotes, stashes, status] = await Promise.all([
                readRefNames(repository),
                gitOutput(repository, ['remote']),
                orEmpty(readStashes(limited)),
                gitOutput(repository, [
                    '--no-optional-locks',
                    'status',
                    '--porcelain=v2',
                    '--untracked-files=all',
                    '-z'
                ])
            ])
            const { unstaged, staged } = parseStatus(status ?? '')
            return {
                ...refNames,
                remotes: (remotes ?? '').split('\n').filter((remote) => remote !== ''),
                stashes: stashes.map((stash) => ({ name: stashNameOf(stash.index), message: stash.message })),
                unstaged,
                staged
            }
        }
    }
}
