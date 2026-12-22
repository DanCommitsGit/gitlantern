import type { CommandRecord } from '../../shared/command-record'
import {
    dropStashAction,
    formatCommand,
    PATHS_FROM_STDIN,
    unstageFromHeadAction
} from '../../shared/git-actions'
import type { StashPlan } from '../../shared/stash-plan'
import { runAction } from './run-action'
import { runGit, type GitRepository } from './run-git'
import { runWithIndex, withIndexCopy } from './temporary-index'

const NO_STASH = 'No stash was made.'

// What to add to git's message when it can't take the staged changes out of the files.
function stagedOnlyHelp(gitOutput: string): string {
    if (gitOutput.includes('cannot apply binary patch')) {
        return `Git can't stash only the staged changes when they include a binary file. ${NO_STASH} Stash changes can stash the files whole.`
    }
    if (gitOutput.includes('patch does not apply')) {
        return `Git can't take staged changes out of a file that has unstaged edits on the same or next line. ${NO_STASH}`
    }
    return NO_STASH
}

// The newest stash's commit, or an empty string when there are no stashes.
async function readNewestStash(repository: GitRepository): Promise<string> {
    const result = await runGit({
        ...repository,
        gitArguments: ['rev-parse', '-q', '--verify', 'refs/stash']
    })
    return result.stdout.toString().trim()
}

// Git saves the stash before it takes the changes out of the files, and keeps the stash when that second step fails.
async function pushStagedOnly(repository: GitRepository, plan: StashPlan): Promise<CommandRecord[]> {
    const newestBefore = await readNewestStash(repository)
    const record = await runAction(repository, plan.action)
    if (record.exitCode === 0 || (await readNewestStash(repository)) === newestBefore) return [record]
    const dropRecord = await runAction(repository, dropStashAction(0))
    return [{ ...record, output: `${record.output}\n${stagedOnlyHelp(record.output)}` }, dropRecord]
}

async function pushFromIndexCopy(
    repository: GitRepository,
    plan: Extract<StashPlan, { kind: 'picked' }>
): Promise<CommandRecord[]> {
    const record = await withIndexCopy(repository, async (indexFile) => {
        await runWithIndex(
            repository,
            indexFile,
            ['--literal-pathspecs', 'reset', '-q', 'HEAD', ...PATHS_FROM_STDIN],
            plan.unstageInCopy.map((path) => `${path}\0`).join('')
        )
        const ran = await runAction(repository, {
            ...plan.action,
            environment: { GIT_INDEX_FILE: indexFile }
        })
        // The temporary index is no part of the command you'd type.
        return { ...ran, typedCommand: formatCommand(plan.action.typedArguments) }
    })
    if (record.exitCode !== 0 || plan.restorePaths.length === 0) return [record]
    return [record, await runAction(repository, unstageFromHeadAction(plan.restorePaths))]
}

/** Makes the stash the plan describes. The first record with a nonzero exit code is what went wrong. */
export async function pushStash(repository: GitRepository, plan: StashPlan): Promise<CommandRecord[]> {
    if (plan.kind === 'staged') return pushStagedOnly(repository, plan)
    if (plan.kind === 'picked' && plan.unstageInCopy.length > 0) return pushFromIndexCopy(repository, plan)
    return [await runAction(repository, plan.action)]
}
