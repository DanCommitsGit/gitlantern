import { existsSync, readFileSync } from 'node:fs'
import { matchDocumentedKey } from '../shared/git-config-keys'

/** The file `scripts/git-config-docs.mts` writes. */
export interface GitConfigDocs {
    gitVersion: string
    license: string
    source: string
    /** Each key as git documents it, such as `remote.<name>.url`, with its description. */
    settings: Record<string, string>
}

/** Reads the descriptions file, or returns null when it isn't there. */
export function readGitConfigDocs(path: string): GitConfigDocs | null {
    return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as GitConfigDocs) : null
}

/** Finds the description of a key, ignoring the key's case. A documented key with a placeholder covers its instances. */
export function describeGitConfigKey(docs: GitConfigDocs | null): (key: string) => string | null {
    const names = Object.keys(docs?.settings ?? {})
    return (key) => {
        const documentedName = docs === null ? null : matchDocumentedKey(key, names)
        return documentedName === null ? null : (docs?.settings[documentedName] ?? null)
    }
}
