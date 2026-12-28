import { execFile, spawn } from 'node:child_process'

/** Opens `folder` in the program or macOS app at `programPath`, which keeps running after GitLantern quits. */
export function launchEditor(programPath: string, folder: string): Promise<void> {
    return new Promise((resolve, reject) => {
        if (process.platform === 'darwin' && programPath.endsWith('.app')) {
            execFile('/usr/bin/open', ['-a', programPath, folder], (error) =>
                error ? reject(error) : resolve()
            )
            return
        }
        const environment = { ...process.env }
        // An editor built on Electron would start as plain Node with this variable.
        delete environment['ELECTRON_RUN_AS_NODE']
        const editor = spawn(programPath, [folder], { detached: true, stdio: 'ignore', env: environment })
        editor.once('error', reject)
        editor.once('spawn', () => {
            editor.unref()
            resolve()
        })
    })
}
