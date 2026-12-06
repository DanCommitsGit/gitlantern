import { app } from 'electron'
import { join } from 'node:path'

/**
 * Keeps settings and state in the lowercase `gitlantern` folder that earlier versions used.
 * Electron would otherwise name the folder after `productName` in package.json, which on
 * case-sensitive Linux file systems is a different, empty folder.
 * Must run before the app is ready, because Chromium fixes its session data folder then.
 * Does nothing when --user-data-dir is passed, so that folder is used.
 */
export function keepDataFolderName(): void {
    if (app.commandLine.hasSwitch('user-data-dir')) return
    app.setPath('userData', join(app.getPath('appData'), 'gitlantern'))
}
