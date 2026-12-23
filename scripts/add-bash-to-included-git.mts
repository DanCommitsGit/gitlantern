// dugite downloads git for Windows with bash only as sh.exe. Without a bash.exe, a script that starts with
// `#!/usr/bin/env bash`, such as npm or a hook, finds Windows' own bash.exe, which runs in WSL.
import { copyFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

if (process.platform === 'win32') {
    const require = createRequire(import.meta.url)
    const shells = join(dirname(require.resolve('dugite/package.json')), 'git', 'usr', 'bin')
    copyFileSync(join(shells, 'sh.exe'), join(shells, 'bash.exe'))
}
