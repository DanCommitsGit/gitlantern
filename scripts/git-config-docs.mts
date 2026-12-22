// Writes resources/git-config-docs.json from the config documentation of one git version.
// Usage: node scripts/git-config-docs.mts 2.56.1
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { convertConfigDocs, includedConfigFiles } from './git-config-docs-converter.mts'

const version = process.argv[2]
if (version === undefined || !/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error('Usage: node scripts/git-config-docs.mts <git version, such as 2.56.1>')
}

const rawBase = `https://raw.githubusercontent.com/git/git/v${version}/Documentation/`

async function download(path: string): Promise<string> {
    const response = await fetch(`${rawBase}${path}`)
    if (!response.ok) throw new Error(`${path}: ${response.status} ${response.statusText}`)
    return response.text()
}

const mainText = await download('config.adoc')
const names = includedConfigFiles(mainText)
const files = await Promise.all(names.map(async (name) => ({ name, text: await download(`config/${name}`) })))

const output = {
    gitVersion: version,
    license: 'GPL-2.0-only',
    source: `https://github.com/git/git/tree/v${version}/Documentation/config`,
    settings: convertConfigDocs({ name: 'config.adoc', text: mainText }, files)
}
const outputPath = resolve(import.meta.dirname, '../resources/git-config-docs.json')
mkdirSync(dirname(outputPath), { recursive: true })
writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`)
console.log(`Wrote ${Object.keys(output.settings).length} descriptions to ${outputPath}`)
