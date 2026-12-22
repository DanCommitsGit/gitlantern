import { isRebaseEntry, rebaseStepOf } from './reflog-moves'
import { runGit, type GitRepository } from './run-git'

const MAX_ENTRY_COUNT = 1000

export interface RebaseReflog {
    // Whether nothing was committed, amended or reset since git stopped.
    isUntouchedSinceStop: boolean
    // Whether anything was committed, amended, reset or resolved since the rebase started.
    hasWork: boolean
}

/** What HEAD's reflog says about the stopped rebase. Without a reflog, it counts as worked on. */
export async function readRebaseReflog(repository: GitRepository): Promise<RebaseReflog> {
    const result = await runGit({
        ...repository,
        gitArguments: ['reflog', `--max-count=${MAX_ENTRY_COUNT}`, '--format=%gs', 'HEAD']
    })
    const messages = result.exitCode === 0 ? result.stdout.toString().split('\n') : []
    const startIndex = messages.findIndex((message) => rebaseStepOf(message) === 'start')
    if (startIndex === -1) return { isUntouchedSinceStop: false, hasWork: true }
    return {
        isUntouchedSinceStop: isRebaseEntry(messages[0]),
        // Git writes a continue entry only when it commits what was staged or resolved.
        hasWork: messages
            .slice(0, startIndex)
            .some((message) => !isRebaseEntry(message) || rebaseStepOf(message) === 'continue')
    }
}
