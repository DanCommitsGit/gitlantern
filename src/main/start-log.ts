import { app } from 'electron'
import { arch, release, type } from 'node:os'
import { isInstalledForAllUsers } from './install-scope'
import { logInfo } from './log'

async function describeInstall(): Promise<string> {
    if (!app.isPackaged) return 'development build'
    if (process.env.PORTABLE_EXECUTABLE_FILE) return 'portable'
    if (process.platform !== 'win32') return 'installed'
    return (await isInstalledForAllUsers()) ? 'installed for all users' : 'installed for one user'
}

/** Writes the versions and the kind of install to the log, so the log shows which build and system it came from. */
export async function logStart(): Promise<void> {
    logInfo(
        `GitLantern ${app.getVersion()} (${await describeInstall()}), Electron ${process.versions.electron}, ` +
            `${type()} ${release()} ${arch()}`
    )
}
