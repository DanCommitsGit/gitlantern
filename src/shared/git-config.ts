import type { CommandRecord } from './command-record'

export const CONFIG_FILE_SCOPES = ['system', 'global', 'local', 'worktree'] as const

export type ConfigFileScope = (typeof CONFIG_FILE_SCOPES)[number]

/**
 * Where git read a value from: one of the config files, the command line, or a file of the git that ships with
 * GitLantern.
 */
export type ConfigScope = ConfigFileScope | 'command' | 'included-git'

export interface GitConfigEntry {
    scope: ConfigScope
    /** The file the value was read from. Null for the command line. */
    file: string | null
    /** True when `file` is an include file that the scope's own file includes, rather than the scope's own file. */
    isIncluded: boolean
    /** The name as git prints it, with the section and variable in lower case and the subsection as written. */
    name: string
    value: string
    /** True for a key written without "=", which git reads as true for an on/off setting. `value` is then empty. */
    hasNoValue?: true
}

export interface GitConfigSnapshot {
    hasRepository: boolean
    isWorktreeConfigEnabled: boolean
    /** The file each scope's tab edits, or null when git doesn't say. */
    files: Record<ConfigFileScope, string | null>
    /** In the order git read them, so a later entry overrides an earlier one of the same name. */
    entries: GitConfigEntry[]
    /** The system file and the files it includes that only an administrator can change. */
    filesNeedingAdministrator: string[]
}

/** A config file to write to: one of the four scopes, or an include file that the last read reported. */
export type GitConfigTarget = { kind: ConfigFileScope } | { kind: 'file'; path: string }

export type GitConfigOperation =
    /** Sets a key that has one value. */
    | { kind: 'set'; value: string }
    /** Changes one value of a key that has several. */
    | { kind: 'replace'; previousValue: string; value: string }
    | { kind: 'add'; value: string }
    | { kind: 'unset' }
    /** Removes one value of a key that has several. */
    | { kind: 'remove-value'; value: string }

export interface GitConfigChange {
    target: GitConfigTarget
    name: string
    operation: GitConfigOperation
}

/**
 * How saving changes to system settings ended. `records` holds the commands that ran, including the ones before a
 * declined or failed one.
 */
export type GitConfigSaveResult =
    | { outcome: 'saved' | 'declined' | 'unavailable'; records: CommandRecord[] }
    | {
          outcome: 'failed'
          records: CommandRecord[]
          /** The change git refused, or null when no single change is at fault. */
          failedChangeIndex: number | null
          message: string
      }

/** A key from `git help --config`, with the effect of changing it. */
export interface DocumentedConfigKey {
    /** As git documents it, such as `remote.<name>.url` or `alias.*`. */
    name: string
    effect: ConfigEffect
}

export type ConfigEffect = 'command-line-only' | 'changes-gitlantern'
