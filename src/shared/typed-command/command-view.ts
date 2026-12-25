import type { LogScope } from '../history-types'
import { readLogArguments } from './read-log-arguments'
import type { TypedGitCommand } from './read-typed-command'

export type CommandView =
    | { kind: 'history'; scope: LogScope }
    | { kind: 'commits'; listArguments: string[]; limit: number | null; graph: 'shown' | 'hidden' | null }
    | { kind: 'file-history'; path: string }
    | { kind: 'blame'; path: string }
    | { kind: 'changes'; list: 'unstaged' | 'staged' | null; path: string | null }
    | { kind: 'reflog' }
    | { kind: 'commit'; revision: string }
    | { kind: 'clone'; url: string }

// Patterns, pathspec magic and folders can match more than one file.
function isOneFile(path: string): boolean {
    return path !== '' && !/^:|[*?]|[/\\]$|^\.\.?$/.test(path)
}

/** The one word of `words`, which may follow --, or null. */
function onlyOperand(words: string[]): string | null {
    if (words[0] === '--') return words.length === 2 ? words[1] : null
    return words.length === 1 && !words[0].startsWith('-') ? words[0] : null
}

/** The view for the arguments of `git log`. */
export function logView(logArguments: string[]): CommandView | null {
    const read = readLogArguments(logArguments)
    if (!read) return null
    const { listArguments, limit, graph, paths, leavesCommitsOut } = read
    if (graph === 'shown' && leavesCommitsOut) return null
    if (limit === null && graph === null) {
        if (listArguments.length === 0) return { kind: 'history', scope: 'this-branch' }
        const only = listArguments.length === 1 ? listArguments[0] : null
        if (only === '--all') return { kind: 'history', scope: 'all-branches' }
        if (only === '--first-parent') return { kind: 'history', scope: 'first-parent' }
        const others = listArguments.slice(0, listArguments.indexOf('--'))
        if (paths.length === 1 && isOneFile(paths[0]) && others.every((argument) => argument === '--follow'))
            return { kind: 'file-history', path: paths[0] }
    }
    return { kind: 'commits', listArguments, limit, graph }
}

function diffView(diffArguments: string[]): CommandView | null {
    let rest = diffArguments
    let list: 'unstaged' | 'staged' = 'unstaged'
    if (rest[0] === '--staged' || rest[0] === '--cached') {
        list = 'staged'
        rest = rest.slice(1)
    }
    if (rest.length === 0 || (rest.length === 1 && rest[0] === '--'))
        return { kind: 'changes', list, path: null }
    if (rest.length === 2 && rest[0] === '--' && isOneFile(rest[1]))
        return { kind: 'changes', list, path: rest[1] }
    return null
}

function reflogView(reflogArguments: string[]): CommandView | null {
    const rest = reflogArguments[0] === 'show' ? reflogArguments.slice(1) : reflogArguments
    return rest.length === 0 || (rest.length === 1 && rest[0] === 'HEAD') ? { kind: 'reflog' } : null
}

function showView(showArguments: string[]): CommandView | null {
    if (showArguments.length === 0) return { kind: 'commit', revision: 'HEAD' }
    const [revision] = showArguments
    // Flags, files at a revision, ranges, trees and blobs.
    if (showArguments.length > 1 || /^[-^]|:|\.\.|\^[@!-]|\^\{(tree|blob)\}/.test(revision)) return null
    return { kind: 'commit', revision }
}

/** The view that shows everything a command asks for, or null when no view does. */
export function commandView(typed: TypedGitCommand): CommandView | null {
    if (typed.needsShell || typed.isUncertain || typed.commands.length !== 1) return null
    const [{ options, subcommand, subcommandArguments }] = typed.commands
    if (!options.every((option) => option === '--no-pager' || option === '-P')) return null
    const operand = onlyOperand(subcommandArguments)

    switch (subcommand) {
        case 'log':
            return logView(subcommandArguments)
        case 'blame':
            return operand !== null && isOneFile(operand) ? { kind: 'blame', path: operand } : null
        case 'status':
            return subcommandArguments.every((argument) =>
                /^(-[sb]+|--short|--branch|--long)$/.test(argument)
            )
                ? { kind: 'changes', list: null, path: null }
                : null
        case 'diff':
            return diffView(subcommandArguments)
        case 'reflog':
            return reflogView(subcommandArguments)
        case 'show':
            return showView(subcommandArguments)
        case 'clone':
            return operand !== null ? { kind: 'clone', url: operand } : null
        default:
            return null
    }
}
