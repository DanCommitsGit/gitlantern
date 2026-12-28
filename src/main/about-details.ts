import { app } from 'electron'
import type { AboutDetails } from '../shared/about-details'
import type { GitCheck } from '../shared/gitlantern-api'

const SYSTEM_NAMES: Partial<Record<NodeJS.Platform, string>> = { win32: 'Windows', darwin: 'macOS' }

/** A null `readGit` leaves `gitVersion` null. */
export async function readAboutDetails(readGit: (() => Promise<GitCheck>) | null): Promise<AboutDetails> {
    const check = await readGit?.()
    return {
        version: app.getVersion(),
        gitVersion: check === undefined || check.state === 'missing' ? null : check.version,
        system: `${SYSTEM_NAMES[process.platform] ?? 'Linux'} ${process.getSystemVersion()}`
    }
}
