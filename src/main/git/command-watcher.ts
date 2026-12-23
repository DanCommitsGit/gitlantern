import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { readGitFile } from './read-git-file'
import { readRebaseFolder } from './rebase-messages'
import { doneFileOf } from './running-command'

const POLL_MILLISECONDS = 250

// Changes each time git starts or finishes a command.
async function readProgress(gitFolder: string): Promise<string> {
    const done = await readGitFile(gitFolder, join('rebase-merge', 'done'))
    const folder = await readRebaseFolder(gitFolder)
    const hasEnded = folder !== null && existsSync(join(folder, 'command-exit'))
    return `${existsSync(doneFileOf(gitFolder))} ${done} ${hasEnded}`
}

/** Calls `onProgress` each time a rebase starts or finishes a command, until the returned function is called. */
export function watchCommands(gitFolder: string, onProgress: () => void): () => void {
    let last: string | null = null
    let isStopped = false
    const timer = setInterval(() => {
        readProgress(gitFolder).then(
            (progress) => {
                if (isStopped || progress === last) return
                last = progress
                onProgress()
            },
            // git is writing the files; the next read gets them.
            () => undefined
        )
    }, POLL_MILLISECONDS)
    return () => {
        isStopped = true
        clearInterval(timer)
    }
}
