import type { ConfigFileScope, ConfigScope, GitConfigEntry } from '../../../shared/git-config'

export const SCOPE_TABS: readonly { scope: ConfigFileScope; label: string; explanation: string }[] = [
    { scope: 'system', label: 'System', explanation: 'Settings for everyone on this computer.' },
    { scope: 'global', label: 'Global', explanation: 'Your settings for every repository.' },
    { scope: 'local', label: 'Local', explanation: 'Settings for this repository only.' },
    { scope: 'worktree', label: 'Worktree', explanation: 'Settings for this worktree only.' }
]

export const GIT_CONFIG_DOCUMENTATION_URL = 'https://git-scm.com/docs/git-config'

export const COMMAND_LINE_ONLY_EXPLANATION =
    "Only changes git on the command line. GitLantern doesn't use this setting."

export function scopeLabel(scope: ConfigScope): string {
    if (scope === 'command') return 'the command line'
    if (scope === 'included-git') return 'GitLantern'
    return SCOPE_TABS.find((tab) => tab.scope === scope)!.label
}

/** The last part of a file's path. */
export function fileNameOf(path: string): string {
    return path.slice(path.lastIndexOf('/') + 1)
}

/** Where a setting comes from, such as "from Global", or "from included.config" for an include file. */
export function sourceText(entry: GitConfigEntry): string {
    if (entry.scope === 'command') return 'from the command line'
    const isNamedByFile = entry.isIncluded && entry.file !== null && entry.scope !== 'included-git'
    return `from ${isNamedByFile ? fileNameOf(entry.file!) : scopeLabel(entry.scope)}`
}

/** What a setting's value is shown as on screen: its text, or nothing worth showing for an empty value. */
export function valueText(value: string): string {
    return value === '' ? '(empty)' : value
}

/** Rewrites a git error message in plain words, such as that a file can't be changed. */
export function plainConfigError(output: string): string {
    const message = output.trim()
    if (
        /permission denied|access is denied|read-only file system|could not lock config file/i.test(message)
    ) {
        return "GitLantern can't change this file."
    }
    if (/invalid key|key does not contain/i.test(message)) return "Git doesn't accept that name."
    if (/cannot overwrite multiple values/i.test(message)) {
        return 'This setting has several values. Change one of them, or add another.'
    }
    if (message === '') return "Git couldn't make that change."
    return message.replace(/^(error|fatal): /i, '')
}

/** The id of the element that shows a key, which Git settings scrolls to. */
export function configRowId(normalizedName: string): string {
    return `git-config-key-${normalizedName}`
}
