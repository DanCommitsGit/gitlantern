// Writes resources/git-command-docs.json from the command documentation of one git version.
// Usage: node scripts/git-command-docs.mts 2.56.1
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, posix, resolve } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { format, resolveConfig } from 'prettier'
import { convertCommandDoc, includedDocFiles, listedCommands } from './git-command-docs-converter.mts'

const version = process.argv[2]
if (version === undefined || !/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error('Usage: node scripts/git-command-docs.mts <git version, such as 2.56.1>')
}

const rawBase = `https://raw.githubusercontent.com/git/git/v${version}/`

// GitHub answers 503 when hundreds of files are asked for at once.
const MAXIMUM_DOWNLOADS = 8
const MAXIMUM_RETRIES = 5
let activeDownloads = 0
const waitingDownloads: (() => void)[] = []

async function download(path: string): Promise<string> {
    while (activeDownloads >= MAXIMUM_DOWNLOADS)
        await new Promise<void>((done) => waitingDownloads.push(done))
    activeDownloads++
    try {
        let response = await fetch(`${rawBase}${path}`, { signal: AbortSignal.timeout(60_000) })
        for (let attempt = 1; response.status === 503 && attempt <= MAXIMUM_RETRIES; attempt++) {
            await setTimeout(attempt * 5000)
            response = await fetch(`${rawBase}${path}`, { signal: AbortSignal.timeout(60_000) })
        }
        if (!response.ok) throw new Error(`${path}: ${response.status} ${response.statusText}`)
        return await response.text()
    } finally {
        activeDownloads--
        waitingDownloads.shift()?.()
    }
}

// Included files by the path under Documentation/ that names them.
const files = new Map<string, string>()
const downloads = new Map<string, Promise<void>>()

async function downloadIncludes(text: string): Promise<void> {
    await Promise.all(
        includedDocFiles(text).map((path) => {
            let pending = downloads.get(path)
            if (pending === undefined) {
                pending = download(posix.join('Documentation', path)).then((included) => {
                    files.set(path, included)
                    return downloadIncludes(included)
                })
                downloads.set(path, pending)
            }
            return pending
        })
    )
}

const names = listedCommands(await download('command-list.txt'))
const pages = await Promise.all(
    names.map(async (name) => {
        const text = await download(`Documentation/git-${name}.adoc`)
        await downloadIncludes(text)
        return { name, text }
    })
)

const output = {
    gitVersion: version,
    license: 'GPL-2.0-only',
    source: `https://github.com/git/git/tree/v${version}/Documentation`,
    commands: Object.fromEntries(pages.map(({ name, text }) => [name, convertCommandDoc(name, text, files)]))
}
const outputPath = resolve(import.meta.dirname, '../resources/git-command-docs.json')
mkdirSync(dirname(outputPath), { recursive: true })
const options = { ...(await resolveConfig(outputPath)), filepath: outputPath }
writeFileSync(outputPath, await format(JSON.stringify(output, null, 2), options))
console.log(`Wrote ${names.length} commands to ${outputPath}`)
