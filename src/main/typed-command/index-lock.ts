// git leaves index.lock behind when it is ended while it holds the lock, and every later change then fails.
import { existsSync, statSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { reportGitWarning } from '../git/git-reports'

function identityOf(path: string): string | null {
    try {
        const { ino, birthtimeMs } = statSync(path)
        return `${ino} ${birthtimeMs}`
    } catch {
        return null
    }
}

export interface IndexLocks {
    /** Call just before ending git's processes. */
    noteHeld(): void
    /**
     * Removes each lock that appeared during the run and was there when it was ended. Call only once every process of
     * the run has ended.
     */
    removeLeft(): Promise<void>
}

/** Call before the command starts. A lock that exists already is never removed. */
export function watchIndexLocks(gitFolders: string[]): IndexLocks {
    const paths = [...new Set(gitFolders)]
        .map((folder) => join(folder, 'index.lock'))
        .filter((path) => !existsSync(path))
    let held = new Map<string, string>()
    return {
        noteHeld() {
            held = new Map(
                paths.flatMap((path) => {
                    const identity = identityOf(path)
                    return identity === null ? [] : [[path, identity] as const]
                })
            )
        },
        async removeLeft() {
            for (const [path, identity] of held) {
                if (identityOf(path) !== identity) continue
                try {
                    await rm(path)
                } catch (error) {
                    reportGitWarning(`Couldn't remove ${path}: ${String(error)}`)
                }
            }
        }
    }
}
