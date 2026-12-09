import { readFileSync } from 'node:fs'
import { normalize } from 'node:path'
import { mostRecentFirst } from './most-recent-first'
import { unescapeXml } from './xml-text'

export interface JetBrainsProject {
    path: string
    // Milliseconds since 1970, or 0 when the file doesn't say.
    activeAt: number
}

/** The projects in a JetBrains IDE's `options/recentProjects.xml`. */
export function jetBrainsProjectsOf(xml: string, homePath: string): JetBrainsProject[] {
    return [...xml.matchAll(/<entry key="([^"]*)">([\s\S]*?)<\/entry>/g)].map(([, key, details]) => {
        const timestamp =
            /name="activationTimestamp" value="(\d+)"/.exec(details) ??
            /name="projectOpenTimestamp" value="(\d+)"/.exec(details)
        return {
            path: normalize(unescapeXml(key).replace('$USER_HOME$', homePath)),
            activeAt: timestamp === null ? 0 : Number(timestamp[1])
        }
    })
}

/** The project folders in all of `files`, which are one IDE's versions, most recently active first. */
export function readJetBrainsFolders(files: string[], homePath: string): string[] {
    return mostRecentFirst(
        files.flatMap((file) =>
            jetBrainsProjectsOf(readFileSync(file, 'utf8'), homePath).map(
                ({ path, activeAt }) => [path, activeAt] as const
            )
        )
    )
}
