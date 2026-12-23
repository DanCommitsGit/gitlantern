// On Windows, each command of a rebase runs in a job object that holds the command's shell and everything the shell
// starts. A shell writes its Windows process id to `command-winpid`. While `command-grouping` exists, the shell then
// waits until `command-grouped` holds that id, which GitLantern writes once it has tried to make the job.
import { existsSync, readFileSync, statSync, watch, writeFileSync, type FSWatcher } from 'node:fs'
import { rm, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { reportGitWarning } from './git-reports'
import { loadWindowsJobs } from './windows-jobs'

/** The job's name for the command whose shell has `windowsId`, in the rebase whose files are in `folder`. */
export function commandGroupName(folder: string, windowsId: string): string {
    return `Local\\GitLantern-${basename(folder)}-${windowsId}`
}

/** Runs `run`, a git command that can run commands from a rebase's list, and puts each command in a job. */
export async function whileGroupingCommands<T>(folder: string, run: () => Promise<T>): Promise<T> {
    const jobs = await loadWindowsJobs()
    if (jobs === null) return run()
    const groupingFile = join(folder, 'command-grouping')
    const reportFile = join(folder, 'command-winpid')
    let answered = ''

    // Synchronous, so that two changes to the folder are never handled at once.
    const answerShell = (): void => {
        try {
            const report = readFileSync(reportFile, 'utf8')
            if (!/^\d+\n$/.test(report)) return
            const writtenMilliseconds = statSync(reportFile).mtimeMs
            if (answered === `${report}${writtenMilliseconds}`) return
            answered = `${report}${writtenMilliseconds}`
            // A shell that gave up waiting has removed `command-grouping`. Its command may have started programs by
            // now, which a job made this late would not hold.
            if (!existsSync(groupingFile)) {
                writeFileSync(groupingFile, '')
                return
            }
            const windowsId = report.trim()
            jobs.add(commandGroupName(folder, windowsId), Number(windowsId), writtenMilliseconds)
            writeFileSync(join(folder, 'command-grouped'), report)
        } catch {
            // `command-winpid` can be missing or in use; the shell's next change to it brings another try.
        }
    }

    let watcher: FSWatcher
    try {
        // The folder also holds the command's output, which can change many times a second.
        watcher = watch(folder, (_event, name) => {
            if (name === null || name === 'command-winpid' || name === 'command-grouping') answerShell()
        })
    } catch (error) {
        reportGitWarning(`Couldn't watch ${folder}, so Stop command can miss programs: ${String(error)}`)
        return run()
    }
    // Windows raises an error when a watched folder is deleted.
    watcher.on('error', () => undefined)
    try {
        await writeFile(groupingFile, '')
        return await run()
    } finally {
        watcher.close()
        await rm(groupingFile, { force: true })
    }
}
