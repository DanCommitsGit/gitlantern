export interface LogArguments {
    // The flags, revisions and paths that choose commits, in the order typed.
    listArguments: string[]
    limit: number | null
    graph: 'shown' | 'hidden' | null
    // The paths after --.
    paths: string[]
    // The words before -- that aren't flags or their values. git takes each as a revision or a path.
    operands: string[]
    // listArguments with each value joined to its flag, so that git can't read a value as an option.
    gitArguments: string[]
    // The list skips commits between the ones shown, so no graph can be drawn.
    leavesCommitsOut: boolean
}

// Flags that change nothing in the History list.
const IGNORED =
    /^(--oneline|--decorate(=(short|full|auto))?|--(no-)?abbrev-commit|--color(=(always|never|auto))?|--no-color)$/
const WITHOUT_VALUE = [
    '--all',
    '--first-parent',
    '--all-match',
    '--invert-grep',
    '-i',
    '--regexp-ignore-case',
    '-E',
    '--extended-regexp',
    '-F',
    '--fixed-strings',
    '-P',
    '--perl-regexp',
    '--merges',
    '--no-merges',
    '--not',
    '--pickaxe-regex',
    '--pickaxe-all',
    '--follow',
    '--cherry-pick',
    '--simplify-by-decoration',
    '--full-history'
]
// git takes a value for these only after =.
const WITH_OPTIONAL_VALUE = ['--branches', '--tags', '--remotes', '--ancestry-path']
const WITH_ATTACHED_VALUE = ['--min-parents', '--max-parents']
// git takes a value for these after = or as the next word.
const WITH_VALUE = [
    '--glob',
    '--exclude',
    '--author',
    '--committer',
    '--grep',
    '--since',
    '--after',
    '--until',
    '--before',
    '--skip',
    '--diff-filter'
]
const LEAVING_COMMITS_OUT = [
    '--author',
    '--committer',
    '--grep',
    '--since',
    '--after',
    '--until',
    '--before',
    '--merges',
    '--no-merges',
    '--min-parents',
    '--max-parents',
    '-S',
    '-G',
    '--diff-filter',
    '--cherry-pick',
    '--simplify-by-decoration',
    '--skip',
    '--follow'
]

/** Reads the arguments of `git log`, or returns null when one of them isn't covered. */
export function readLogArguments(logArguments: string[]): LogArguments | null {
    const read: LogArguments = {
        listArguments: [],
        limit: null,
        graph: null,
        paths: [],
        operands: [],
        gitArguments: [],
        leavesCommitsOut: false
    }
    let isFollowing = false
    let hasRevisionOrPath = false

    for (let index = 0; index < logArguments.length; index++) {
        const argument = logArguments[index]
        if (argument === '--') {
            read.paths = logArguments.slice(index + 1)
            if (read.paths.length > 0) {
                read.listArguments.push(...logArguments.slice(index))
                read.gitArguments.push(...logArguments.slice(index))
            }
            break
        }
        if (!argument.startsWith('-')) {
            hasRevisionOrPath = true
            read.listArguments.push(argument)
            read.gitArguments.push(argument)
            read.operands.push(argument)
            continue
        }
        if (IGNORED.test(argument)) continue
        if (argument === '--graph' || argument === '--no-graph') {
            read.graph = argument === '--graph' ? 'shown' : 'hidden'
            continue
        }

        const limit = /^(?:-n|-(?=\d)|--max-count(?:=|$))(.*)$/s.exec(argument)
        if (limit) {
            const isSeparate = argument === '-n' || argument === '--max-count'
            const count = isSeparate ? (logArguments[++index] ?? '') : limit[1]
            if (!/^\d+$/.test(count)) return null
            read.limit = Number(count)
            continue
        }

        const isPickaxe = /^-[SG]/.test(argument)
        const equals = argument.indexOf('=')
        let flag = argument
        if (isPickaxe) flag = argument.slice(0, 2)
        else if (equals !== -1) flag = argument.slice(0, equals)
        const hasAttachedValue = flag !== argument
        const words = [argument]

        if (isPickaxe || WITH_VALUE.includes(flag)) {
            if (!hasAttachedValue) {
                if (index + 1 === logArguments.length) return null
                words.push(logArguments[++index])
            }
        } else if (WITH_ATTACHED_VALUE.includes(flag)) {
            if (!hasAttachedValue) return null
        } else if (!WITH_OPTIONAL_VALUE.includes(flag)) {
            if (!WITHOUT_VALUE.includes(flag) || hasAttachedValue) return null
        }
        const [, value] = words
        // Joined to an empty value, -S or -G would take the next word.
        if (isPickaxe && value === '') return null
        if (value === undefined) read.gitArguments.push(argument)
        else read.gitArguments.push(isPickaxe ? flag + value : `${flag}=${value}`)
        isFollowing ||= flag === '--follow'
        read.leavesCommitsOut ||= LEAVING_COMMITS_OUT.includes(flag)
        read.listArguments.push(...words)
    }

    // git refuses --follow without exactly one path.
    if (isFollowing && (read.paths.length > 1 || (read.paths.length === 0 && !hasRevisionOrPath))) return null
    read.leavesCommitsOut ||= read.paths.length > 0
    return read
}

/** Whether a `commits` view with these arguments skips commits, so its graph is hidden. */
export function leavesCommitsOut(listArguments: string[]): boolean {
    return readLogArguments(listArguments)?.leavesCommitsOut ?? true
}
