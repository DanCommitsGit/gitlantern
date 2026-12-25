import { argumentNames } from './argument-names'
import { COMMAND_DESCRIPTIONS, COMMON_FLAGS, FLAG_CHOICES, SUBCOMMAND_DESCRIPTIONS } from './command-words'
import { quoteWord } from './quote-word'
import { readGitCommand } from './read-git-command'
import { scanLine, type TypedCommandOptions, type Word } from './split-words'
import type {
    CommandFlag,
    CommandFlags,
    CommandName,
    Suggestion,
    SuggestionNames,
    Suggestions
} from './suggestion-types'

export interface SuggestRequest extends TypedCommandOptions {
    text: string
    cursor: number
    commands: CommandName[]
    flagsOf: (command: string, subcommand: string | null) => CommandFlags
    names: SuggestionNames
    /** The lines typed before in this repository, newest first. */
    recentCommands: string[]
}

const MAXIMUM_ITEMS = 50
const MAXIMUM_RECENT_COMMANDS = 5
const REPEATABLE_FLAGS: Record<string, string[]> = {
    clean: ['-f', '--force', '-e', '--exclude'],
    commit: ['-m', '--message', '--trailer'],
    log: ['--author', '--grep', '--exclude'],
    merge: ['-m', '--message'],
    push: ['-o', '--push-option'],
    tag: ['-m', '--message']
}
// Flags whose value is a commit or branch.
const FLAGS_WITH_A_REVISION = ['--onto', '--source']

// Operators with < or > send output to a file. The others end a command.
function isRedirect(word: Word): boolean {
    return word.isOperator && /[<>]/.test(word.value)
}

function isSeparator(word: Word): boolean {
    return word.isOperator && !isRedirect(word)
}

/** The words of the last command in `words`, without redirects. Null when the next word is a redirect's target. */
function lastCommandWords(words: Word[]): Word[] | null {
    let command: Word[] = []
    for (let index = 0; index < words.length; index++) {
        const word = words[index]
        if (isSeparator(word)) command = []
        else if (!isRedirect(word)) command.push(word)
        else {
            // The 2 of 2>file belongs to the redirect.
            const previous = command.at(-1)
            if (previous?.end === word.start && /^\d+$/.test(previous.value)) command.pop()
            if (index + 1 === words.length) return null
            index++
        }
    }
    return command
}

function withoutValue(flag: string): string {
    return flag.replace(/=.*$/s, '')
}

/** The flags in `commandArguments`, without their values. Grouped short flags such as -am count as -a and -m. */
function flagsIn(commandArguments: string[]): Set<string> {
    const flags = new Set<string>()
    for (const argument of commandArguments) {
        if (argument === '--') break
        if (!argument.startsWith('-')) continue
        flags.add(withoutValue(argument))
        if (/^-[A-Za-z]{2,}$/.test(argument)) for (const letter of argument.slice(1)) flags.add(`-${letter}`)
    }
    return flags
}

/** The common flags first, then the other flags git or the documentation lists. */
function allFlags(key: string, fromGit: CommandFlag[]): (CommandFlag & { takesValue: boolean })[] {
    const spellings = (flag: CommandFlag): string[] => [flag.name, ...flag.sameAs].map(withoutValue)
    const common = (COMMON_FLAGS[key] ?? []).map(({ flag, description, takesValue }) => {
        const name = withoutValue(flag)
        const known = fromGit.find((candidate) => spellings(candidate).includes(name))
        return {
            name: flag,
            description,
            sameAs: known ? spellings(known).filter((spelling) => spelling !== name) : [],
            takesValue: takesValue ?? flag.endsWith('=')
        }
    })
    const listed = new Set(common.map((flag) => withoutValue(flag.name)))
    const others = fromGit
        .filter((flag) => !listed.has(withoutValue(flag.name)))
        .map((flag) => ({ ...flag, takesValue: flag.name.endsWith('=') }))
    return [...common, ...others]
}

/** Those that start with `typed`, then those that hold `part` elsewhere. */
function matching<Item>(items: Item[], textOf: (item: Item) => string, typed: string, part = typed): Item[] {
    const starting = items.filter((item) => textOf(item).startsWith(typed))
    if (part === '') return starting
    return [
        ...starting,
        ...items.filter((item) => !textOf(item).startsWith(typed) && textOf(item).includes(part))
    ]
}

function commandItems(commands: CommandName[], typed: string): Suggestion[] {
    const known = new Map(commands.map((command) => [command.name, command]))
    const everyday = Object.entries(COMMAND_DESCRIPTIONS)
        .filter(([name]) => commands.length === 0 || known.has(name))
        .map(([name, description]) => ({ name, description, isAlias: false }))
    const others =
        typed === '' ? [] : commands.filter((command) => !Object.hasOwn(COMMAND_DESCRIPTIONS, command.name))
    return matching([...everyday, ...others], (command) => command.name, typed).map(
        ({ name, description, isAlias }) => ({
            text: name,
            kind: isAlias ? 'alias' : 'command',
            description,
            insertText: `${name} `
        })
    )
}

function recentItems(recentCommands: string[]): Suggestion[] {
    return recentCommands
        .flatMap((command) => {
            const afterGit = /^git(?:\.exe)?\s+(.+)$/is.exec(command.trim())?.[1]
            return afterGit === undefined
                ? []
                : [{ text: command, kind: 'recent' as const, description: '', insertText: afterGit }]
        })
        .slice(0, MAXIMUM_RECENT_COMMANDS)
}

/** What could go at `cursor` in a typed line. The items are suggestions only, and the line runs as it is. */
export function suggest(request: SuggestRequest): Suggestions {
    const { text, cursor, commands, flagsOf, names, recentCommands, platform } = request
    const nothing: Suggestions = { replaceStart: cursor, replaceEnd: cursor, items: [] }

    const typedPart = text.slice(0, cursor)
    const line = scanLine(typedPart, { platform })
    if (line.commentRanges.some(([, end]) => end === typedPart.length)) return nothing

    const lastWord = line.words.at(-1)
    const current =
        lastWord && !lastWord.isOperator && !line.endsWithSpace && lastWord.end === typedPart.length
            ? lastWord
            : null
    if (current?.hasExpansion) return nothing
    const words = lastCommandWords(current ? line.words.slice(0, -1) : line.words)
    if (words === null || words.length === 0) return nothing
    const isGit = platform === 'win32' ? /^git(\.exe)?$/i : /^git$/
    if (!isGit.test(words[0].value)) return nothing

    const typed = current?.value ?? ''
    const replaceStart = current?.start ?? cursor
    const fullWords = scanLine(text, { platform }).words
    const replaceEnd = current
        ? (fullWords.find((word) => !word.isOperator && word.start === replaceStart)?.end ?? cursor)
        : cursor
    const found = (items: Suggestion[]): Suggestions => ({
        replaceStart,
        replaceEnd,
        items: items.slice(0, MAXIMUM_ITEMS)
    })

    const beforeCursor = words.slice(1).map((word) => word.value)
    const git = readGitCommand(beforeCursor)
    if (git.subcommand === null) {
        // The word is one of git's own options or the value of one, such as the folder after -C.
        if (typed.startsWith('-') || readGitCommand([...beforeCursor, 'x']).subcommand !== 'x') return nothing
        const isStartOfLine = words[0].start === line.words[0].start
        const isNothingTyped =
            current === null && beforeCursor.length === 0 && text.slice(cursor).trim() === ''
        const recent = isNothingTyped && isStartOfLine ? recentItems(recentCommands) : []
        return found([...recent, ...commandItems(commands, typed)])
    }

    const command = git.subcommand
    const commandArguments = git.subcommandArguments
    const dashes = commandArguments.indexOf('--')
    const isAfterDashes = dashes !== -1

    // The words of this command after the cursor count too.
    const afterCursor: string[] = []
    for (const word of fullWords) {
        if (word.start < replaceEnd) continue
        if (isSeparator(word)) break
        afterCursor.push(word.value)
    }
    const used = flagsIn([...commandArguments, ...afterCursor])

    const subcommandWords = Object.hasOwn(SUBCOMMAND_DESCRIPTIONS, command)
        ? SUBCOMMAND_DESCRIPTIONS[command]
        : {}
    const commandFlags = flagsOf(command, null)
    const subcommands = [...new Set([...Object.keys(subcommandWords), ...commandFlags.subcommands])]
    const firstPositional = commandArguments.find((argument) => !argument.startsWith('-'))
    const subcommand = subcommands.find((name) => name === firstPositional) ?? null
    // `git stash` with no subcommand takes the flags of `git stash push`.
    const flagSubcommand = subcommand ?? (command === 'stash' ? 'push' : null)
    const key = flagSubcommand === null ? command : `${command} ${flagSubcommand}`
    const flags = allFlags(
        key,
        flagSubcommand === null ? commandFlags.flags : flagsOf(command, flagSubcommand).flags
    )

    const valueFlags = new Set(
        flags
            .filter((flag) => flag.takesValue)
            .flatMap((flag) => [flag.name, ...flag.sameAs].map(withoutValue))
    )
    // The flag whose value the next word is.
    const flagWaitingFor = (argument: string | undefined): string | null => {
        if (argument === undefined || !argument.startsWith('-')) return null
        const isGroup = /^-[A-Za-z]{2,}$/.test(argument) && !flags.some((flag) => flag.name === argument)
        const flag = isGroup ? `-${argument.at(-1)}` : argument
        return valueFlags.has(flag) ? flag : null
    }
    const positionals: string[] = []
    for (let index = 0; index < commandArguments.length; index++) {
        const argument = commandArguments[index]
        if (isAfterDashes && index >= dashes) {
            if (index > dashes) positionals.push(argument)
        } else if (flagWaitingFor(argument)) index++
        else if (!argument.startsWith('-')) positionals.push(argument)
    }
    if (subcommand !== null) positionals.shift()

    const waitingFlag = isAfterDashes ? null : flagWaitingFor(commandArguments.at(-1))
    if (waitingFlag === null && !isAfterDashes && typed.startsWith('-')) {
        const equals = typed.indexOf('=')
        if (equals !== -1) {
            const flag = typed.slice(0, equals)
            const choices = Object.hasOwn(FLAG_CHOICES, flag) ? FLAG_CHOICES[flag] : []
            return found(
                matching(choices, (choice) => choice, typed.slice(equals + 1)).map((choice) => ({
                    text: `${flag}=${choice}`,
                    kind: 'choice',
                    description: '',
                    insertText: `${flag}=${choice} `
                }))
            )
        }
        const repeatable = Object.hasOwn(REPEATABLE_FLAGS, command) ? REPEATABLE_FLAGS[command] : []
        const unused = flags.filter((flag) =>
            [flag.name, ...flag.sameAs]
                .map(withoutValue)
                .every((spelling) => !used.has(spelling) || repeatable.includes(spelling))
        )
        return found(
            matching(unused, (flag) => flag.name, typed, typed.replace(/^-+/, '')).map(
                ({ name, description }) => ({
                    text: name,
                    kind: 'flag',
                    description,
                    insertText: name.endsWith('=') ? name : `${name} `
                })
            )
        )
    }

    if (waitingFlag === null && !isAfterDashes && subcommands.length > 0 && firstPositional === undefined) {
        return found(
            matching(subcommands, (name) => name, typed).map((name) => ({
                text: name,
                kind: 'subcommand',
                description: subcommandWords[name] ?? '',
                insertText: `${name} `
            }))
        )
    }

    if (waitingFlag !== null && !FLAGS_WITH_A_REVISION.includes(waitingFlag)) return nothing
    const position = {
        command: waitingFlag === null ? command : 'merge',
        subcommand: waitingFlag === null ? subcommand : null,
        flags: used,
        positionals,
        isAfterDashes
    }
    const onLine = new Set(positionals)
    const candidates = argumentNames(position, names).filter((candidate) => !onLine.has(candidate.name))
    return found(
        matching(candidates, (candidate) => candidate.name, typed).map(({ name, kind, description }) => {
            // Without the ./ git would read a file such as -n as a flag.
            const argument = kind === 'file' && name.startsWith('-') ? `./${name}` : name
            return { text: name, kind, description, insertText: `${quoteWord(argument, { platform })} ` }
        })
    )
}
