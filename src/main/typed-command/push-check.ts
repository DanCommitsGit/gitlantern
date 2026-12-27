import type { CommandQuestion } from '../../shared/typed-command/command-question'
import { readGitCommand } from '../../shared/typed-command/read-git-command'
import { ACTION_TIMEOUT_MILLISECONDS } from '../git/run-action'
import { runGit, type GitRepository } from '../git/run-git'

export interface PushCheck {
    // Branch names, "tag v1" for tags, and full ref names for the rest.
    overwritten: string[]
    deleted: string[]
    // The remote's name, or null when the address git would push to isn't one remote's.
    remote: string | null
}

export interface PushCheckOptions {
    environment?: NodeJS.ProcessEnv
    signal?: AbortSignal
}

// A dry run that sends push options can die before git lists anything, so none are sent.
const CHECK_SETTINGS = ['-c', 'push.pushOption=']
// --dry-run comes last, so that nothing typed earlier can turn it off or take it as its value. --no-push-option is
// repeated because an unfinished option such as a final -o takes the first one as its value.
const CHECK_OPTIONS = [
    '--no-push-option',
    '--no-push-option',
    '--no-verify',
    '--no-quiet',
    '--porcelain',
    '--dry-run'
]

function refName(ref: string): string {
    return ref.replace(/^refs\/heads\//, '').replace(/^refs\/tags\//, 'tag ')
}

// git leaves the user name and password out of the address it prints.
function withoutUserInfo(url: string): string {
    return url.replace(/^([a-z][a-z0-9+.-]*:\/\/)?[^/@]*@/i, '$1')
}

async function remoteNameFor(repository: GitRepository, urls: string[]): Promise<string | null> {
    const result = await runGit({ ...repository, gitArguments: ['remote', '-v'] })
    const names = new Set<string>()
    for (const line of result.stdout.toString().split('\n')) {
        const match = /^([^\t]+)\t(.+) \(push\)\r?$/.exec(line)
        if (match && urls.includes(withoutUserInfo(match[2]))) names.add(match[1])
    }
    return names.size === 1 ? [...names][0] : null
}

/**
 * Asks git what a push would overwrite or delete, without sending anything. Null when git gives no answer.
 * `gitArguments` are the words after `git`, with aliases expanded. Never pass a shell alias, which would run. Options
 * such as --receive-pack start their program here too, so ask about those first.
 */
export async function checkPush(
    repository: GitRepository,
    gitArguments: string[],
    options: PushCheckOptions = {}
): Promise<PushCheck | null> {
    const { subcommandArguments } = readGitCommand(gitArguments)
    // git would open the help page.
    if (subcommandArguments.includes('--help') || subcommandArguments.includes('-h')) return null
    const afterSubcommand = gitArguments.length - subcommandArguments.length
    const subcommandStart = afterSubcommand - 1
    const separator = subcommandArguments.indexOf('--')
    const end = separator === -1 ? gitArguments.length : afterSubcommand + separator
    let output: string
    try {
        const result = await runGit({
            ...repository,
            gitArguments: [
                ...gitArguments.slice(0, subcommandStart),
                ...CHECK_SETTINGS,
                ...gitArguments.slice(subcommandStart, end),
                ...CHECK_OPTIONS,
                ...gitArguments.slice(end)
            ],
            environment: options.environment,
            signal: options.signal,
            timeoutMilliseconds: ACTION_TIMEOUT_MILLISECONDS,
            logDescription: 'git push --dry-run'
        })
        output = result.stdout.toString()
    } catch {
        options.signal?.throwIfAborted()
        return null
    }

    const overwritten = new Set<string>()
    const deleted = new Set<string>()
    const urls: string[] = []
    let hasRefs = false
    // git can exit with an error after listing refs, when it would refuse only some of them.
    for (const line of output.split(/\r?\n/)) {
        if (line.startsWith('To ')) urls.push(withoutUserInfo(line.slice(3)))
        const [flag, refs] = line.split('\t')
        if (refs === undefined || flag.length !== 1) continue
        hasRefs = true
        const name = refName(refs.slice(refs.indexOf(':') + 1))
        if (flag === '+') overwritten.add(name)
        if (flag === '-') deleted.add(name)
    }
    if (!hasRefs) return null
    return {
        overwritten: [...overwritten],
        deleted: [...deleted],
        remote: await remoteNameFor(repository, urls)
    }
}

/** The question to ask before a push, or null when it overwrites and deletes nothing. */
export function questionForPush({ overwritten, deleted, remote }: PushCheck): CommandQuestion | null {
    if (overwritten.length === 0 && deleted.length === 0) return null
    const where = remote ?? 'the remote'
    const overwrite = overwritten.length > 0 ? `Overwrite ${overwritten.join(', ')}` : null
    const remove = deleted.length > 0 ? `${overwrite ? 'delete' : 'Delete'} ${deleted.join(', ')}` : null
    return {
        title: `${[overwrite, remove].filter(Boolean).join(' and ')} on ${where}?`,
        detail: overwrite
            ? `Commits that only ${where} has are lost there. Undo can't bring them back.`
            : `Undo can't bring back what a push deletes on ${where}.`,
        confirmLabel: overwrite ? 'Force push' : 'Delete'
    }
}
