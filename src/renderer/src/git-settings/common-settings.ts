export const COMMON_GROUPS = ['You', 'Signing', 'Files', 'Branches', 'Remotes'] as const

export type CommonGroup = (typeof COMMON_GROUPS)[number]

export interface SettingChoice {
    /** What is written to the config file. */
    value: string
    label: string
}

export interface CommonSetting {
    group: CommonGroup
    label: string
    key: string
    description?: string
    /** The fixed values to pick from. A setting with neither this nor `choosesRemote` is free text. */
    choices?: readonly SettingChoice[]
    /** How git reads a stored value. Without it, the value must be spelled exactly as a choice is. */
    valueKind?: 'boolean' | 'autocrlf' | 'push-default'
    isWindowsOnly?: boolean
    /** True when the choices are the names of the repository's remotes. */
    choosesRemote?: boolean
}

const ON_OFF: readonly SettingChoice[] = [
    { value: 'true', label: 'On' },
    { value: 'false', label: 'Off' }
]

/** The settings on the Common page of Git settings, in the order shown. */
export const COMMON_SETTINGS: readonly CommonSetting[] = [
    { group: 'You', label: 'Name', key: 'user.name', description: 'Shown as the author of your commits.' },
    { group: 'You', label: 'Email', key: 'user.email', description: 'Saved in every commit you make.' },
    {
        group: 'Signing',
        label: 'Sign commits',
        key: 'commit.gpgSign',
        choices: ON_OFF,
        valueKind: 'boolean'
    },
    {
        group: 'Signing',
        label: 'Key type',
        key: 'gpg.format',
        choices: [
            { value: 'openpgp', label: 'OpenPGP' },
            { value: 'ssh', label: 'SSH' },
            { value: 'x509', label: 'X.509' }
        ]
    },
    {
        group: 'Signing',
        label: 'Signing key',
        key: 'user.signingKey',
        description: 'A key ID, or the path of an SSH key.'
    },
    {
        group: 'Files',
        label: 'Line endings',
        key: 'core.autocrlf',
        choices: [
            { value: 'true', label: 'CRLF in your files, LF in commits' },
            { value: 'input', label: 'Change CRLF to LF in commits' },
            { value: 'false', label: 'Leave as they are' }
        ],
        valueKind: 'autocrlf'
    },
    {
        group: 'Files',
        label: 'Long file paths',
        key: 'core.longpaths',
        description: 'Allows paths longer than 260 characters.',
        choices: ON_OFF,
        valueKind: 'boolean',
        isWindowsOnly: true
    },
    { group: 'Branches', label: 'First branch in a new repository', key: 'init.defaultBranch' },
    {
        group: 'Remotes',
        label: 'Remove deleted remote branches when fetching',
        key: 'fetch.prune',
        choices: ON_OFF,
        valueKind: 'boolean'
    },
    {
        group: 'Remotes',
        label: 'Branch to push to',
        key: 'push.default',
        choices: [
            { value: 'simple', label: 'The upstream branch, if it has the same name' },
            { value: 'upstream', label: 'The upstream branch' },
            { value: 'current', label: 'A branch with the same name' },
            { value: 'matching', label: 'Every branch with a matching name' },
            { value: 'nothing', label: "Don't push unless a branch is named" }
        ],
        valueKind: 'push-default'
    },
    {
        group: 'Remotes',
        label: 'Push remote for all branches',
        key: 'remote.pushDefault',
        description: "A branch's own Push to setting comes first.",
        choosesRemote: true
    },
    {
        group: 'Remotes',
        label: 'Credential helper',
        key: 'credential.helper',
        description: 'The program that saves your passwords and tokens.'
    }
]
