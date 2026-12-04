// electron-builder beforePack hook. dugite's postinstall downloads git only for the
// machine's architecture, so each Mac build downloads git for the architecture it packs.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { Arch } from 'electron-builder'

const require = createRequire(import.meta.url)

export default function downloadGitForArch(context: { electronPlatformName: string; arch: Arch }): void {
    if (context.electronPlatformName !== 'darwin') return
    const architecture = Arch[context.arch]
    if (architecture !== 'x64' && architecture !== 'arm64') {
        throw new Error(`No included git for the Mac architecture ${architecture}`)
    }
    // Child process so each call reads its own npm_config_arch, and a download failure can't exit the build process.
    execFileSync(process.execPath, [require.resolve('dugite/script/download-git.js')], {
        env: { ...process.env, npm_config_arch: architecture },
        stdio: 'inherit'
    })
}
