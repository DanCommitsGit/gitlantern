import type { ScannedLine, Word } from './split-words'

export interface SplitCommands {
    // The words of each command, the program first.
    commands: Word[][]
    isUncertain: boolean
}

const SEPARATORS = ['|', '||', '&&', ';', '&', '|&', '\n']
const REDIRECTS = ['<', '>', '>>', '<<<', '<>', '<&', '>&', '&>', '&>>', '>|', '<<', '<<-']
// Keywords that have a command right after them.
const KEYWORDS_BEFORE_A_COMMAND = ['if', 'then', 'else', 'elif', 'while', 'until', 'do', '!', '{']
const OTHER_KEYWORDS = ['for', 'fi', 'done', 'case', 'esac', 'function', 'select', 'coproc', '}', '[[']
// Programs that run other commands given to them.
const RUNNERS = [
    'sh',
    'bash',
    'zsh',
    'cmd',
    'powershell',
    'pwsh',
    'eval',
    'exec',
    'source',
    '.',
    'sudo',
    'env',
    'command',
    'nohup',
    'time',
    'nice',
    'timeout',
    'parallel'
]

/** The words after `xargs` and its options, or null when an option isn't known. */
function commandAfterXargs(words: Word[]): Word[] | null {
    for (let index = 0; index < words.length; index++) {
        const { value } = words[index]
        if (!value.startsWith('-')) return words.slice(index)
        if (/^-[nPLIdEsa]$/.test(value)) index++
        else if (
            !/^-([0rtpxo]+|[nPLIdEsaiel].+|[iel])$/.test(value) &&
            !/^--(null|no-run-if-empty|verbose|interactive|exit|open-tty)$/.test(value) &&
            !/^--(max-args|max-procs|max-lines|max-chars|delimiter|eof|replace|arg-file)=/.test(value)
        )
            return null
    }
    return []
}

/** Splits a line, and the lines inside its substitutions, into the commands the shell would run. */
export function splitShellCommands(line: ScannedLine): SplitCommands {
    const commands: Word[][] = []
    let isUncertain = line.isUncertain

    function addCommand(words: Word[]): void {
        let rest = words
        while (rest.length > 0) {
            const [first] = rest
            const isKeyword = !first.isQuoted && KEYWORDS_BEFORE_A_COMMAND.includes(first.value)
            if (!isKeyword && !/^[A-Za-z_]\w*\+?=/.test(first.value)) break
            isUncertain = true
            rest = rest.slice(1)
        }
        if (rest.length === 0) return
        const [program, ...programArguments] = rest
        if (!program.isQuoted && OTHER_KEYWORDS.includes(program.value)) {
            isUncertain = true
            return
        }
        commands.push(rest)
        // cmd.exe and /bin/sh are cmd and sh.
        const name = program.value.toLowerCase().replace(/^.*[/\\]|\.exe$/g, '')
        if (
            program.hasExpansion ||
            RUNNERS.includes(name) ||
            (program.value === 'find' && programArguments.some((word) => /^-(exec|ok)/.test(word.value)))
        )
            isUncertain = true
        if (program.value === 'xargs') {
            const command = commandAfterXargs(programArguments)
            if (command) addCommand(command)
            else isUncertain = true
        }
    }

    let words: Word[] = []
    for (let index = 0; index < line.words.length; index++) {
        const word = line.words[index]
        if (!word.isOperator) {
            words.push(word)
        } else if (REDIRECTS.includes(word.value)) {
            // The lines of a heredoc would read as commands.
            if (word.value === '<<' || word.value === '<<-') isUncertain = true
            const previous = words.at(-1)
            // The 2 of 2>file belongs to the redirect.
            if (previous && previous.end === word.start && /^\d+$/.test(previous.value)) words.pop()
            if (line.words[index + 1]?.isOperator === false) index++
        } else {
            // Parentheses and ;; belong to subshells, functions and case.
            if (!SEPARATORS.includes(word.value)) isUncertain = true
            addCommand(words)
            words = []
        }
    }
    addCommand(words)

    for (const substitution of line.substitutions) {
        const inner = splitShellCommands(substitution)
        commands.push(...inner.commands)
        isUncertain ||= inner.isUncertain
    }
    return { commands, isUncertain }
}
