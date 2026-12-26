const MINIMUM_MAJOR_VERSION = 2
// safe.bareRepository arrived in 2.38.
const MINIMUM_MINOR_VERSION = 38

/** Whether `git version` named at least this version. */
export function isGitVersionAtLeast(versionOutput: string, leastMajor: number, leastMinor: number): boolean {
    const match = /^git version (\d+)\.(\d+)/.exec(versionOutput)
    if (match === null) return false

    const major = Number(match[1])
    const minor = Number(match[2])
    return major > leastMajor || (major === leastMajor && minor >= leastMinor)
}

export function isSupportedGitVersion(versionOutput: string): boolean {
    return isGitVersionAtLeast(versionOutput, MINIMUM_MAJOR_VERSION, MINIMUM_MINOR_VERSION)
}
