import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { popStashAction } from '../../shared/git-actions'
import type { CommandRecord } from '../../shared/command-record'
import { readGitFolders } from './git-folders'
import { hasStopFiles, readStop } from './operation'
import { runAction } from './run-action'
import type { GitRepository } from './run-git'
import { renewStoppedHandChanges } from './stopped-merge'
import { stageAgain, type StagedChanges } from './staged-changes'
import { readStashTip } from './stashes'

export interface RebaseStep {
    record: CommandRecord
    isStopped: boolean
    hasConflicts: boolean
    // The rebase finished, and the changes git had set aside conflicted on the way back and are in Stashes.
    hasStashConflict: boolean
}

// When the pre-rebase hook refuses, git keeps the changes it had set aside and leaves a rebase that never started.
async function putBackUnstartedAutostash(repository: GitRepository): Promise<void> {
    const [gitFolder] = await readGitFolders(repository)
    const rebaseFolder = join(gitFolder, 'rebase-merge')
    if (!existsSync(join(rebaseFolder, 'autostash')) || existsSync(join(rebaseFolder, 'head-name'))) return
    const quit = await runAction(repository, {
        typedArguments: ['rebase', '--quit'],
        gitArguments: ['rebase', '--quit']
    })
    if (quit.exitCode !== 0) return
    const restored = await runAction(repository, {
        typedArguments: ['stash', 'pop', '--index'],
        gitArguments: ['stash', 'pop', '--index']
    })
    if (restored.exitCode !== 0) await runAction(repository, popStashAction())
}

/**
 * Runs a command that starts or carries on a rebase. When the rebase is over afterwards, stages `staged` again, which
 * git's autostash leaves unstaged.
 */
export async function runRebaseStep(
    repository: GitRepository,
    run: () => Promise<CommandRecord>,
    staged: StagedChanges | null
): Promise<RebaseStep> {
    const stashTipBefore = await readStashTip(repository)
    const record = await run()
    if (record.exitCode !== 0) await putBackUnstartedAutostash(repository)
    // A rebase that stops can exit with 0.
    if (await hasStopFiles(repository)) {
        // Done at the stop, so that `git rebase --continue` in a terminal asks about each file once too.
        await renewStoppedHandChanges(repository)
        const { hasConflicts } = await readStop(repository)
        return { record, isStopped: true, hasConflicts, hasStashConflict: false }
    }
    const hasStashConflict = (await readStashTip(repository)) !== stashTipBefore
    if (!hasStashConflict && staged !== null) await stageAgain(repository, staged)
    return { record, isStopped: false, hasConflicts: false, hasStashConflict }
}
