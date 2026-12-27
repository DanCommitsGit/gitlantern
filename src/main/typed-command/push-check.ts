import { readGitCommand } from '../../shared/typed-command/read-git-command'
import { ACTION_TIMEOUT_MILLISECONDS } from '../git/run-action'
import { runGit, type GitRepository, type GitResult } from '../git/run-git'
import { maskSecrets } from './mask-secrets'

export interface PushedRefs {
    // Branch names, "tag v1" for tags, and full ref names for the rest.
    overwritten: string[]
    deleted: string[]
    // The remote's name, or null when the address git would push to isn't one remote's.
    remote: string | null
}

/** `reason` is git's error output, or null when there is none to show. */
export type PushCheck = ({ isAnswered: true } & PushedRefs) | { isAnswered: false; reason: string | null }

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

// Hints are advice about the next command, not why this one failed.
function reasonOf(stderr: string): string | null {
    const lines = stderr.split(/\r?\n/).filter((line) => !line.startsWith('hint:'))
    return maskSecrets(lines.join('\n').trim()) || null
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
 * Asks git what a push would overwrite or delete, without sending anything.
 * `gitArguments` are the words after `git`, with aliases expanded. Never pass a shell alias, which would run. Options
 * such as --receive-pack start their program here too, so ask about those first.
 */
export async function checkPush(
    repository: GitRepository,
    gitArguments: string[],
    options: PushCheckOptions = {}
): Promise<PushCheck> {
    const { subcommandArguments } = readGitCommand(gitArguments)
    // git would open the help page.
    if (subcommandArguments.includes('--help') || subcommandArguments.includes('-h'))
        return { isAnswered: false, reason: null }
    const afterSubcommand = gitArguments.length - subcommandArguments.length
    const subcommandStart = afterSubcommand - 1
    const separator = subcommandArguments.indexOf('--')
    const end = separator === -1 ? gitArguments.length : afterSubcommand + separator
    let result: GitResult
    try {
        result = await runGit({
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
    } catch {
        options.signal?.throwIfAborted()
        return { isAnswered: false, reason: null }
    }
    const lines = result.stdout.toString().split(/\r?\n/)

    const overwritten = new Set<string>()
    const deleted = new Set<string>()
    const urls: string[] = []
    // git can exit with an error after listing refs, when it would refuse only some of them.
    for (const line of lines) {
        if (line.startsWith('To ')) urls.push(withoutUserInfo(line.slice(3)))
        const [flag, refs] = line.split('\t')
        if (refs === undefined || flag.length !== 1) continue
        const name = refName(refs.slice(refs.indexOf(':') + 1))
        if (flag === '+') overwritten.add(name)
        if (flag === '-') deleted.add(name)
    }
    // Done shows that git listed every ref, also with exit code 1, when it would refuse some of them.
    const isWholeList = lines.includes('Done') && (result.exitCode === 0 || result.exitCode === 1)
    // Listed losses count even when the list is partial, as when one of two addresses fails.
    if (!isWholeList && overwritten.size === 0 && deleted.size === 0) {
        return { isAnswered: false, reason: reasonOf(result.stderr.toString()) }
    }
    return {
        isAnswered: true,
        overwritten: [...overwritten],
        deleted: [...deleted],
        remote: await remoteNameFor(repository, urls)
    }
}
