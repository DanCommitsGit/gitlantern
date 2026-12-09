import { readFileSync } from 'node:fs'
import { mostRecentFirst } from './most-recent-first'
import { unescapeXml } from './xml-text'

export interface VisualStudioEntry {
    /** A solution or project file, or a folder. */
    path: string
    // Milliseconds since 1970, or 0 when the file doesn't say.
    accessedAt: number
}

/** The local entries in the start window's recent list, stored in Visual Studio's `ApplicationPrivateSettings.xml`. */
export function visualStudioEntriesOf(xml: string): VisualStudioEntry[] {
    const value = /<collection name="CodeContainers\.Offline"><value name="value">([^<]*)<\/value>/.exec(
        xml
    )?.[1]
    if (value === undefined) return []
    const entries: unknown = JSON.parse(unescapeXml(value))
    if (!Array.isArray(entries)) return []
    return entries.flatMap((entry: unknown) => {
        const details = (
            entry as {
                Value?: {
                    LocalProperties?: { FullPath?: unknown }
                    LastAccessed?: unknown
                    IsLocal?: unknown
                }
            } | null
        )?.Value
        const path = details?.LocalProperties?.FullPath
        if (typeof path !== 'string' || details?.IsLocal === false) return []
        const accessedAt = typeof details?.LastAccessed === 'string' ? Date.parse(details.LastAccessed) : NaN
        return [{ path, accessedAt: Number.isNaN(accessedAt) ? 0 : accessedAt }]
    })
}

/** The paths in all of `files`, one file per installed version, most recently opened first. */
export function readVisualStudioPaths(files: string[]): string[] {
    return mostRecentFirst(
        files.flatMap((file) =>
            visualStudioEntriesOf(readFileSync(file, 'utf8')).map(
                ({ path, accessedAt }) => [path, accessedAt] as const
            )
        )
    )
}
