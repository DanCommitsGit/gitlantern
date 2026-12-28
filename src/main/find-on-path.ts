import { accessSync, constants, statSync } from 'node:fs'
import { delimiter, isAbsolute, join } from 'node:path'

function isExecutableFile(filePath: string): boolean {
    try {
        accessSync(filePath, constants.X_OK)
        return statSync(filePath).isFile()
    } catch {
        return false
    }
}

/** The full path of the program `name` in the folders of `searchPath`, or null when there is none. */
export function findOnPath(name: string, searchPath: string = process.env['PATH'] ?? ''): string | null {
    const executableName = process.platform === 'win32' ? `${name}.exe` : name

    // Relative entries are skipped because they resolve against the current folder.
    for (const folder of searchPath.split(delimiter)) {
        if (!isAbsolute(folder)) continue
        const programPath = join(folder, executableName)
        if (isExecutableFile(programPath)) return programPath
    }

    return null
}
