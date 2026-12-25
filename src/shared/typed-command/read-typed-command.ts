import { readGitCommand, type GitCommand } from './read-git-command'
import { splitShellCommands } from './split-shell-commands'
import { scanLine, type ScannedLine, type TypedCommandOptions } from './split-words'

export interface TypedGitCommand {
    kind: 'git'
    needsShell: boolean
    commands: GitCommand[]
    // The first word of each command in the line that isn't git.
    otherPrograms: string[]
    // The line may run commands that aren't listed, or run them differently.
    isUncertain: boolean
}

export interface TypedCommandProblem {
    kind: 'problem'
    problem: 'empty' | 'not-git' | 'unfinished-quote' | 'placeholder'
    // The first placeholder, such as <name>.
    placeholder?: string
}

const PLACEHOLDER = /<[A-Za-z][A-Za-z0-9 _-]*>/g

export function isGit(program: string, { platform }: TypedCommandOptions): boolean {
    return platform === 'win32' ? /^git(\.exe)?$/i.test(program) : program === 'git'
}

function isInComment(line: ScannedLine, index: number): boolean {
    return (
        line.commentRanges.some(([from, to]) => index >= from && index < to) ||
        line.substitutions.some((substitution) => isInComment(substitution, index))
    )
}

// Text such as <div> inside a longer quoted string is part of a message, not a placeholder.
function findPlaceholder(text: string, line: ScannedLine): string | undefined {
    return [...text.matchAll(PLACEHOLDER)].find((match) => {
        if (isInComment(line, match.index)) return false
        const end = match.index + match[0].length
        const quoted = line.quotedRanges.find(([from, to]) => match.index >= from && end <= to)
        return !quoted || (quoted[0] === match.index && quoted[1] === end)
    })?.[0]
}

export function readTypedCommand(
    text: string,
    options: TypedCommandOptions
): TypedGitCommand | TypedCommandProblem {
    const trimmed = text.trim()
    const line = scanLine(trimmed, options)
    if (line.words.length === 0) return { kind: 'problem', problem: 'empty' }
    if (line.isQuoteUnfinished) return { kind: 'problem', problem: 'unfinished-quote' }
    const placeholder = findPlaceholder(trimmed, line)
    if (placeholder !== undefined) return { kind: 'problem', problem: 'placeholder', placeholder }
    if (!isGit(line.words[0]?.value ?? '', options)) return { kind: 'problem', problem: 'not-git' }

    const split = splitShellCommands(line)
    const commands: GitCommand[] = []
    const otherPrograms: string[] = []
    let isUncertain = split.isUncertain
    for (const [program, ...programArguments] of split.commands) {
        if (!isGit(program.value, options)) {
            otherPrograms.push(program.value)
            continue
        }
        const command = readGitCommand(programArguments.map((word) => word.value))
        commands.push(command)
        if (programArguments[command.options.length]?.hasExpansion) isUncertain = true
    }
    return { kind: 'git', needsShell: line.needsShell, commands, otherPrograms, isUncertain }
}
