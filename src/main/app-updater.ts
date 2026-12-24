import { app, shell } from 'electron'
import { autoUpdater } from 'electron-updater'
import { IPC_CHANNELS } from '../shared/gitlantern-api'
import { sendToAllWindows } from './broadcast'
import { logError, logInfo } from './log'
import type { SettingsStore } from './settings'
import { isInstalledForAllUsers } from './install-scope'
import type { UpdateState } from '../shared/update-types'
import { createUpdater, type Updater } from './updater'

const RELEASES_URL = 'https://github.com/DanCommitsGit/gitlantern/releases'

function describeUpdateState(state: UpdateState): string {
    return 'version' in state ? `${state.kind} ${state.version}` : state.kind
}

export function createAppUpdater(settingsStore: SettingsStore): Updater {
    // Failures reach the log through the 'error' event.
    autoUpdater.logger = null
    let loggedState = describeUpdateState({ kind: 'idle' })

    const updater = createUpdater(autoUpdater, {
        currentVersion: app.getVersion(),
        // The macOS build has no Developer ID signature, which installing an update there needs.
        // The portable build is a single exe that the installer-based update would not replace.
        canInstall: process.platform !== 'darwin' && !process.env.PORTABLE_EXECUTABLE_FILE,
        canCheck: app.isPackaged,
        installNeedsAdmin: isInstalledForAllUsers(),
        isAutomatic: () => settingsStore.get('autoUpdate'),
        openDownloadPage: (version) => void shell.openExternal(`${RELEASES_URL}/tag/v${version}`),
        onChange: (status) => {
            // Status changes that leave the update's state the same aren't logged.
            const stateDescription = describeUpdateState(status.state)
            if (stateDescription !== loggedState) logInfo(`Update: ${stateDescription}`)
            loggedState = stateDescription
            sendToAllWindows(IPC_CHANNELS.updateStatusChanged, status)
        },
        onError: (error) => logError('Update failed', error)
    })
    return {
        ...updater,
        install: () => {
            const { state } = updater.status()
            if (state.kind === 'ready') logInfo(`Installing update ${state.version} now`)
            return updater.install()
        }
    }
}
