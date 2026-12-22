import type {
    ConfigEffect,
    ConfigFileScope,
    ConfigScope,
    DocumentedConfigKey,
    GitConfigEntry,
    GitConfigSnapshot,
    GitConfigTarget
} from '../../../shared/git-config'
import { configEffectOf } from '../../../shared/git-config-effects'
import {
    displayConfigKey,
    isMultiValuedKey,
    matchDocumentedKey,
    normalizeConfigKey,
    placeholdersOf,
    sectionOf
} from '../../../shared/git-config-keys'

const SCOPES: readonly ConfigScope[] = ['included-git', 'system', 'global', 'local', 'worktree', 'command']

/** A key that has a row: a documented key, or one that is set in a file. */
export interface ConfigKey {
    /** The name to show, spelled as git documents it, such as `core.autoCRLF`. */
    name: string
    /** The name as `git config --list` prints it, which identifies the key. */
    normalizedName: string
    /** The documented key this one is, such as `remote.<name>.url` for `remote.origin.url`. */
    documentedName: string | null
    effect: ConfigEffect
    /** True when git documents the key as taking several values. */
    isKnownMultiValued: boolean
    /** True when git uses all the values: it is known to take several, or a file holds several. */
    isMultiValued: boolean
    /** The settings of this key in every file, in the order git read them. */
    entries: GitConfigEntry[]
}

export type ConfigItem =
    | { kind: 'key'; key: ConfigKey; sectionName: string; sortName: string }
    /** A row to add an instance of a documented key that has a placeholder. */
    | {
          kind: 'add-instance'
          documentedName: string
          effect: ConfigEffect
          sectionName: string
          sortName: string
      }

export interface ConfigSection {
    /** The part of the keys before the first dot, in lower case. */
    name: string
    /** How many keys in the section are set in any file. */
    setCount: number
    items: ConfigItem[]
}

/** The key a row shows, or the documented key a row to add an instance is for. */
export function itemName(item: ConfigItem): string {
    return item.kind === 'key' ? item.key.name : item.documentedName
}

/** The file a change to `entry` goes to: its include file, or else the file of the tab, which is `scope`. */
export function targetOf(scope: ConfigFileScope, entry: GitConfigEntry | undefined): GitConfigTarget {
    return entry?.isIncluded && entry.file !== null ? { kind: 'file', path: entry.file } : { kind: scope }
}

/** The settings of `key` in the file or scope of the tab, which is `scope`. */
export function entriesInScope(key: ConfigKey, scope: ConfigFileScope): GitConfigEntry[] {
    return key.entries.filter((entry) => entry.scope === scope)
}

/**
 * True when the tab's file can hold several values of the key: git documents it as taking several, or the file
 * already holds more than one.
 */
export function isMultiValuedIn(key: ConfigKey, scope: ConfigFileScope): boolean {
    return key.isKnownMultiValued || entriesInScope(key, scope).length > 1
}

/** The settings listed under a row: those from files other than the tab's file, and the tab's own when a later file overrides them. */
export function entriesToList(key: ConfigKey, scope: ConfigFileScope): GitConfigEntry[] {
    return key.entries.filter((entry) => entry.scope !== scope || isOverridden(key, entry))
}

/**
 * True when git uses a later setting of the key instead of this one. A key with several values uses all of them,
 * so none is replaced.
 */
export function isOverridden(key: ConfigKey, entry: GitConfigEntry): boolean {
    return !key.isMultiValued && key.entries.indexOf(entry) < key.entries.length - 1
}

/**
 * Every section of keys, sorted by name. A section lists each documented key, each instance of a documented key
 * with a placeholder that is set in a file, each key set in a file that isn't documented, and a row to add an
 * instance of each documented key with a placeholder.
 */
export function buildConfigSections(
    snapshot: GitConfigSnapshot,
    documentedKeys: readonly DocumentedConfigKey[]
): ConfigSection[] {
    const documentedNames = documentedKeys.map(({ name }) => name)
    const effects = new Map(documentedKeys.map(({ name, effect }) => [name, effect]))

    const entriesByName = new Map<string, GitConfigEntry[]>()
    for (const entry of snapshot.entries) {
        entriesByName.set(entry.name, [...(entriesByName.get(entry.name) ?? []), entry])
    }

    const keys = new Map<string, ConfigKey>()
    function addKey(normalizedName: string, documentedName: string | null): void {
        const entries = entriesByName.get(normalizedName) ?? []
        const name = displayConfigKey(normalizedName, documentedName)
        keys.set(normalizedName, {
            name,
            normalizedName,
            documentedName,
            effect: documentedName === null ? configEffectOf(normalizedName) : effects.get(documentedName)!,
            isKnownMultiValued: isMultiValuedKey(normalizedName),
            isMultiValued:
                isMultiValuedKey(normalizedName) ||
                SCOPES.some((scope) => entries.filter((entry) => entry.scope === scope).length > 1),
            entries
        })
    }

    for (const documentedName of documentedNames) {
        if (placeholdersOf(documentedName).length === 0)
            addKey(normalizeConfigKey(documentedName), documentedName)
    }
    for (const normalizedName of entriesByName.keys()) {
        if (!keys.has(normalizedName))
            addKey(normalizedName, matchDocumentedKey(normalizedName, documentedNames))
    }

    const items: ConfigItem[] = [...keys.values()].map((key) => ({
        kind: 'key',
        key,
        sectionName: sectionOf(key.normalizedName),
        sortName: `${(key.documentedName ?? key.normalizedName).toLowerCase()}\0${key.normalizedName}`
    }))
    for (const { name, effect } of documentedKeys) {
        if (placeholdersOf(name).length > 0) {
            items.push({
                kind: 'add-instance',
                documentedName: name,
                effect,
                sectionName: sectionOf(name),
                // After the instances of the key.
                sortName: `${name.toLowerCase()}\0\uffff`
            })
        }
    }

    const sections = new Map<string, ConfigSection>()
    for (const item of items.toSorted((first, second) => first.sortName.localeCompare(second.sortName))) {
        const section = sections.get(item.sectionName) ?? { name: item.sectionName, setCount: 0, items: [] }
        section.items.push(item)
        if (item.kind === 'key' && item.key.entries.length > 0) section.setCount++
        sections.set(item.sectionName, section)
    }
    return [...sections.values()].toSorted((first, second) => first.name.localeCompare(second.name))
}
