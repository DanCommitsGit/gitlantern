import { readFileSync } from 'node:fs'
import { normalize } from 'node:path'

const XML_ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }

function unescapeXml(text: string): string {
    return text.replace(/&(amp|quot|apos|lt|gt);/g, (_entity, name: string) => XML_ENTITIES[name])
}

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
    const activeTimes = new Map<string, number>()
    for (const file of files) {
        for (const { path, activeAt } of jetBrainsProjectsOf(readFileSync(file, 'utf8'), homePath)) {
            activeTimes.set(path, Math.max(activeAt, activeTimes.get(path) ?? 0))
        }
    }
    return [...activeTimes].sort(([, first], [, second]) => second - first).map(([path]) => path)
}
