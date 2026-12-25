import type { FileChange } from '../repository-types'
import type { SuggestionKind, SuggestionNames } from './suggestion-types'

export interface NamedArgument {
    name: string
    kind: SuggestionKind
    description: string
}

export interface ArgumentPosition {
    command: string
    subcommand: string | null
    // The flags on the line, without their values.
    flags: Set<string>
    // The arguments before the cursor that aren't flags, flag values or the subcommand.
    positionals: string[]
    isAfterDashes: boolean
}

const COMMANDS_WITH_REVISIONS = [
    'checkout',
    'merge',
    'rebase',
    'log',
    'diff',
    'reset',
    'cherry-pick',
    'revert',
    'show'
]
const COMMANDS_WITH_PATHS_AFTER_DASHES = [
    'add',
    'checkout',
    'commit',
    'diff',
    'log',
    'reset',
    'restore',
    'rm',
    'show'
]
const REMOTE_SUBCOMMANDS = ['remove', 'rm', 'rename', 'set-url', 'show', 'prune', 'get-url']
const STASH_SUBCOMMANDS = ['apply', 'pop', 'drop', 'show']
// With one of these, git does not make a local branch from a remote branch's short name.
const FLAGS_WITHOUT_SHORT_NAMES = [
    '-c',
    '-C',
    '-b',
    '-B',
    '--create',
    '--force-create',
    '--orphan',
    '-t',
    '--track',
    '-d',
    '--detach'
]

function named(names: string[], kind: SuggestionKind): NamedArgument[] {
    return names.map((name) => ({ name, kind, description: '' }))
}

function files(...groups: FileChange[][]): NamedArgument[] {
    return named([...new Set(groups.flat().map((change) => change.path))], 'file')
}

function revisions(names: SuggestionNames): NamedArgument[] {
    return [...named([...names.branches, ...names.remoteBranches], 'branch'), ...named(names.tags, 'tag')]
}

function stashes(names: SuggestionNames): NamedArgument[] {
    return names.stashes.map(({ name, message }) => ({ name, kind: 'stash', description: message }))
}

/** The remote branches that `git switch` and `git checkout` make a local branch from, by their short names. */
function shortRemoteNames({ branches, remoteBranches, remotes }: SuggestionNames): NamedArgument[] {
    const remoteBranchesByShortName = new Map<string, string[]>()
    for (const remoteBranch of remoteBranches) {
        // A remote's name can hold a slash, so the longest remote name that fits is the branch's remote.
        const [remote] = remotes
            .filter((name) => remoteBranch.startsWith(`${name}/`))
            .sort((first, second) => second.length - first.length)
        if (remote === undefined) continue
        const shortName = remoteBranch.slice(remote.length + 1)
        remoteBranchesByShortName.set(shortName, [
            ...(remoteBranchesByShortName.get(shortName) ?? []),
            remoteBranch
        ])
    }
    const localBranches = new Set(branches)
    return [...remoteBranchesByShortName]
        .filter(([shortName, sources]) => sources.length === 1 && !localBranches.has(shortName))
        .map(([shortName, [source]]) => ({
            name: shortName,
            kind: 'branch',
            description: `Creates a local branch from ${source}`
        }))
}

/** The names that fit at this place in a command, in the order to list them. */
export function argumentNames(position: ArgumentPosition, names: SuggestionNames): NamedArgument[] {
    const { command, subcommand, flags, positionals, isAfterDashes } = position
    // git rejects an untracked file everywhere but `git add`.
    const changed = (): NamedArgument[] =>
        files(
            names.unstaged.filter((change) => change.status !== '?'),
            names.staged
        )

    if (command === 'add') return files(names.unstaged)
    if (command === 'restore') {
        const isUnstaging = (flags.has('--staged') || flags.has('-S')) && !flags.has('--worktree')
        return isUnstaging ? files(names.staged) : changed()
    }
    if (command === 'rm') return changed()
    if (command === 'stash') {
        if (subcommand === 'push') return isAfterDashes ? changed() : []
        const stashPosition = subcommand === 'branch' ? 1 : 0
        const takesStash = subcommand === 'branch' || STASH_SUBCOMMANDS.includes(subcommand ?? '')
        return takesStash && positionals.length === stashPosition ? stashes(names) : []
    }
    if (isAfterDashes) return COMMANDS_WITH_PATHS_AFTER_DASHES.includes(command) ? changed() : []
    if (command === 'switch') {
        if (flags.has('--detach') || flags.has('-d')) return revisions(names)
    }
    const takesShortName =
        positionals.length === 0 && !FLAGS_WITHOUT_SHORT_NAMES.some((flag) => flags.has(flag))
    const shortNames = takesShortName ? shortRemoteNames(names) : []
    if (command === 'switch') return [...named(names.branches, 'branch'), ...shortNames]
    if (command === 'checkout') {
        return [
            ...named(names.branches, 'branch'),
            ...shortNames,
            ...named(names.remoteBranches, 'branch'),
            ...named(names.tags, 'tag')
        ]
    }
    if (command === 'diff') return [...revisions(names), ...changed()]
    if (COMMANDS_WITH_REVISIONS.includes(command)) return revisions(names)
    if (command === 'branch') {
        if (!['-d', '-D', '-m', '--delete', '--move'].some((flag) => flags.has(flag))) return []
        const isRemote = flags.has('-r') || flags.has('--remotes')
        return named(isRemote ? names.remoteBranches : names.branches, 'branch')
    }
    if (command === 'push' || command === 'pull' || command === 'fetch') {
        if (positionals.length === 0) return named(names.remotes, 'remote')
        if (command === 'push') return named(names.branches, 'branch')
        const prefix = `${positionals[0]}/`
        return named(
            names.remoteBranches
                .filter((branch) => branch.startsWith(prefix))
                .map((branch) => branch.slice(prefix.length)),
            'branch'
        )
    }
    if (command === 'remote') {
        return REMOTE_SUBCOMMANDS.includes(subcommand ?? '') && positionals.length === 0
            ? named(names.remotes, 'remote')
            : []
    }
    if (command === 'tag' && (flags.has('-d') || flags.has('--delete'))) return named(names.tags, 'tag')
    return []
}
