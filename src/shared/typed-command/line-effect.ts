import { commandEffect, type CommandEffect } from './command-effect'
import { commandLoss } from './command-loss'
import type { CommandQuestion } from './command-question'
import { actsElsewhere, whenUndoIsOff, type CommandSituation } from './command-situation'
import { expandAliases, type ExpandedCommand } from './expand-aliases'
import { programStartedBy, programsStartedByGit } from './program-starts'
import { readGitCommand } from './read-git-command'
import { readTypedCommand } from './read-typed-command'
import { repositoryFileOf } from './repository-file'
import { splitShellCommands } from './split-shell-commands'
import { scanLine, type ScannedLine, type Word } from './split-words'

export interface LineContext {
    platform: string
    // Alias names in lower case, without `alias.`, to their values.
    aliases: ReadonlyMap<string, string>
    // The names of git's own commands, which aliases can't replace.
    gitCommandNames: ReadonlySet<string>
    situation: CommandSituation
}

export interface LineEffect {
    onlyReads: boolean
    explanation: string | null
    undo: CommandEffect['undo']
    // About the first thing a command other than a push can lose for good.
    loss: CommandQuestion | null
    // About the first push that can overwrite or delete.
    pushLoss: CommandQuestion | null
    needsPushCheck: boolean
    startsPrograms: string[]
    // The aliases in the line that a shell runs.
    shellAliases: string[]
    // Undo covers nothing while an operation is stopped, files have conflicts or a bisect runs.
    isUndoOff: boolean
    // The line brings in remote branches and tags.
    fetches: boolean
    // The files the line's redirects write to.
    writtenFiles: string[]
}

const WRITING_REDIRECTS = ['>', '>>', '&>', '&>>', '>|', '<>', '>&']

function redirectedFiles(line: ScannedLine): string[] {
    const files = line.words.flatMap((word, index) => {
        if (!word.isOperator || !WRITING_REDIRECTS.includes(word.value)) return []
        const target = line.words[index + 1]?.value ?? ''
        // >&2 and >&- only move output between streams.
        const isStream = word.value === '>&' && /^(\d+|-)$/.test(target)
        return isStream || target === '/dev/null' ? [] : [target]
    })
    return [...files, ...line.substitutions.flatMap(redirectedFiles)]
}

function fetchesFrom({ subcommand, subcommandArguments }: ExpandedCommand): boolean {
    if (subcommand === 'fetch' || subcommand === 'pull') return true
    return subcommand === 'remote' && subcommandArguments.includes('update')
}

/** The sentence for a line that only reads and sends what it reads to files. */
function explainWriting(files: string[], canUndo: boolean): string {
    const written = `Writes the output to ${[...new Set(files)].join(' and ')}.`
    return canUndo && files.every((file) => repositoryFileOf(file) !== null)
        ? written
        : `${written} Undo can't bring back the old contents.`
}

/** What every command of a typed line would do together, or null when the line isn't a git command. */
export function lineEffect(text: string, context: LineContext): LineEffect | null {
    const { platform, aliases, gitCommandNames, situation } = context
    const typed = readTypedCommand(text, { platform })
    if (typed.kind === 'problem') return null

    const scanned = scanLine(text.trim(), { platform })
    const { commands } = splitShellCommands(scanned)
    const writtenFiles = redirectedFiles(scanned)
    const startsPrograms: string[] = []
    const shellAliases: string[] = []
    const effects: CommandEffect[] = []
    let loss: CommandQuestion | null = null
    let pushLoss: CommandQuestion | null = null
    let fetches = false
    let isUncertain = typed.isUncertain
    let isElsewhere = false
    let commandFromXargs: Word | null = null

    commands.forEach((words, index) => {
        const [program, ...programArguments] = words
        const values = programArguments.map((word) => word.value)
        const isFromXargs = program === commandFromXargs
        commandFromXargs = null
        if (program.value === 'xargs') {
            const next = commands[index + 1]?.[0]
            if (next && programArguments.includes(next)) commandFromXargs = next
            // xargs has a program that couldn't be found among its options.
            else if (values.some((value) => !value.startsWith('-'))) startsPrograms.push('xargs')
        }
        const isGit = platform === 'win32' ? /^git(\.exe)?$/i.test(program.value) : program.value === 'git'
        if (!isGit) {
            const started = programStartedBy(program.value, values, platform)
            if (started !== null) startsPrograms.push(started)
            return
        }
        const command = expandAliases(readGitCommand(values), aliases, gitCommandNames)
        const effect = commandEffect(command, situation)
        // Words that the shell or xargs fills in aren't known yet.
        if (isFromXargs || programArguments.some((word) => word.hasExpansion)) {
            if (isFromXargs || !effect.onlyReads) isUncertain = true
            if (command.subcommand === 'push') effect.needsPushCheck = true
            if (isFromXargs) effect.onlyReads = false
        }
        effects.push(effect)
        isElsewhere ||= actsElsewhere(command)
        if (command.subcommand === 'push') pushLoss ??= commandLoss(command, situation)
        else loss ??= commandLoss(command, situation)
        fetches ||= fetchesFrom(command)
        startsPrograms.push(...programsStartedByGit(command))
        if (command.isShellAlias && command.subcommand !== null) shellAliases.push(command.subcommand)
    })

    const startsSomething = startsPrograms.length > 0 || shellAliases.length > 0 || writtenFiles.length > 0
    const onlyReads = !isUncertain && !startsSomething && effects.every((effect) => effect.onlyReads)
    const isUnknown = isUncertain || startsSomething || effects.some((effect) => effect.undo === 'unknown')
    let explanation: string | null = null
    if (onlyReads) explanation = 'Changes nothing.'
    else if (
        !isUncertain &&
        startsPrograms.length === 0 &&
        shellAliases.length === 0 &&
        writtenFiles.length > 0 &&
        writtenFiles.every((file) => file !== '') &&
        effects.every((effect) => effect.onlyReads)
    )
        explanation = explainWriting(writtenFiles, whenUndoIsOff(situation) === null && !isElsewhere)
    else if (!isUncertain && effects.length === 1 && startsPrograms.length === 0 && writtenFiles.length === 0)
        explanation = effects[0].explanation

    return {
        onlyReads,
        explanation,
        undo: isUnknown
            ? 'unknown'
            : effects.some((effect) => effect.undo === 'not-covered')
              ? 'not-covered'
              : 'covered',
        loss,
        pushLoss,
        needsPushCheck: effects.some((effect) => effect.needsPushCheck),
        startsPrograms: [...new Set(startsPrograms)],
        shellAliases,
        isUndoOff: whenUndoIsOff(situation) !== null,
        fetches,
        writtenFiles
    }
}

const FOLDER_COMMANDS = /^(cd|pushd|popd)$/i

/**
 * The question to ask before running the line, or null when nothing can be lost and no other program starts. A line
 * that loses something both with a push and without one gets the question about the one without.
 */
export function questionFor({
    loss,
    pushLoss,
    startsPrograms,
    shellAliases
}: LineEffect): CommandQuestion | null {
    const changesFolder = startsPrograms.find((program) => FOLDER_COMMANDS.test(program))
    const programs = startsPrograms.filter((program) => !FOLDER_COMMANDS.test(program)).join(' and ')
    const cantPromise = 'Undo may not bring back everything.'
    const inFolder = changesFolder
        ? `The commands after ${changesFolder} can start hooks and programs set in that folder's repository.`
        : null
    const alsoStarts = programs ? `This command also starts ${programs}.` : null
    const lost = loss ?? pushLoss
    if (lost) {
        return { ...lost, detail: [lost.detail, inFolder, alsoStarts].filter(Boolean).join(' ') }
    }
    if (inFolder) {
        const detail = `${inFolder} Undo may not bring back what they change.`
        return {
            title: 'Run in another folder?',
            detail: [detail, alsoStarts].filter(Boolean).join(' '),
            confirmLabel: 'Run'
        }
    }
    if (programs) {
        return {
            title: `Start ${programs}?`,
            detail: `This command starts a program other than git. ${cantPromise}`,
            confirmLabel: 'Start'
        }
    }
    if (shellAliases.length === 0) return null
    return {
        title: `Run the ${shellAliases.join(' and ')} alias?`,
        detail: `The alias runs a shell command. ${cantPromise}`,
        confirmLabel: 'Run alias'
    }
}
