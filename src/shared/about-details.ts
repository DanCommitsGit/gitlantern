/** What About GitLantern shows. */
export interface AboutDetails {
    version: string
    /** The version of git found, or null when unknown. */
    gitVersion: string | null
    /** The operating system and its version, such as "Windows 10.0.19045". */
    system: string
}

export function aboutLines({ version, gitVersion, system }: AboutDetails): string[] {
    return [`Version ${version}`, gitVersion === null ? 'git version unknown' : `git ${gitVersion}`, system]
}
