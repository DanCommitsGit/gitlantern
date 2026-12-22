import type {
    GitConfigChange,
    GitConfigEntry,
    GitConfigSnapshot,
    GitConfigTarget
} from '../../../shared/git-config'
import { normalizeConfigKey } from '../../../shared/git-config-keys'
import { writableValue } from './config-revert'

export function targetId(target: GitConfigTarget): string {
    return target.kind === 'file' ? `file:${target.path}` : target.kind
}

/** Identifies the key a change is to, in the file it goes to. */
export function changeKeyId({ target, name }: Pick<GitConfigChange, 'target' | 'name'>): string {
    return `${targetId(target)}\0${normalizeConfigKey(name)}`
}

function isInTarget(entry: GitConfigEntry, target: GitConfigTarget): boolean {
    return target.kind === 'file'
        ? entry.isIncluded && entry.file === target.path
        : entry.scope === target.kind && !entry.isIncluded
}

/** The values of a key in one file, in order, as they would be written. */
export function valuesIn(
    snapshot: GitConfigSnapshot | null,
    name: string,
    target: GitConfigTarget
): string[] {
    const normalizedName = normalizeConfigKey(name)
    return (snapshot?.entries ?? [])
        .filter((entry) => entry.name === normalizedName && isInTarget(entry, target))
        .map(writableValue)
}

/** True when a change to the target waits for Save instead of being written right away. */
export function needsAdministrator(snapshot: GitConfigSnapshot | null, target: GitConfigTarget): boolean {
    const file = target.kind === 'system' ? snapshot?.files.system : target.kind === 'file' && target.path
    return typeof file === 'string' && snapshot!.filesNeedingAdministrator.includes(file)
}

function withChange(
    entries: GitConfigEntry[],
    { target, name, operation }: GitConfigChange,
    systemFile: string | null
): GitConfigEntry[] {
    const normalizedName = normalizeConfigKey(name)
    const isKey = (entry: GitConfigEntry): boolean =>
        entry.name === normalizedName && isInTarget(entry, target)
    const newEntry = (value: string): GitConfigEntry => ({
        scope: 'system',
        file: target.kind === 'file' ? target.path : systemFile,
        isIncluded: target.kind === 'file',
        name: normalizedName,
        value
    })
    const appended = (value: string): GitConfigEntry[] => {
        const lastInFile = entries.findLastIndex((entry) => isInTarget(entry, target))
        const firstLaterScope = entries.findIndex(
            (entry) => entry.scope !== 'system' && entry.scope !== 'included-git'
        )
        const position =
            lastInFile !== -1 ? lastInFile + 1 : firstLaterScope !== -1 ? firstLaterScope : entries.length
        return entries.toSpliced(position, 0, newEntry(value))
    }

    switch (operation.kind) {
        case 'add':
            return appended(operation.value)
        case 'unset':
            return entries.filter((entry) => !isKey(entry))
        case 'remove-value':
            return entries.filter((entry) => !(isKey(entry) && writableValue(entry) === operation.value))
        case 'replace': {
            const index = entries.findIndex(
                (entry) => isKey(entry) && writableValue(entry) === operation.previousValue
            )
            return index === -1 ? appended(operation.value) : entries.with(index, newEntry(operation.value))
        }
        case 'set': {
            const index = entries.findIndex(isKey)
            if (index === -1) return appended(operation.value)
            return entries.flatMap((entry, entryIndex) =>
                entryIndex === index ? [newEntry(operation.value)] : isKey(entry) ? [] : [entry]
            )
        }
    }
}

/** The settings as they would be after saving `changes`. */
export function withPendingChanges(
    snapshot: GitConfigSnapshot,
    changes: readonly GitConfigChange[]
): GitConfigSnapshot {
    return {
        ...snapshot,
        entries: changes.reduce(
            (entries, change) => withChange(entries, change, snapshot.files.system),
            snapshot.entries
        )
    }
}

function hasSameOrderedValues(first: readonly string[], second: readonly string[]): boolean {
    return first.length === second.length && first.every((value, index) => value === second[index])
}

/** Leaves out the changes to each key whose result is what the file already holds. */
export function withoutUnchangedKeys(
    changes: readonly GitConfigChange[],
    snapshot: GitConfigSnapshot
): GitConfigChange[] {
    const result = withPendingChanges(snapshot, changes)
    return changes.filter(
        ({ name, target }) =>
            !hasSameOrderedValues(valuesIn(snapshot, name, target), valuesIn(result, name, target))
    )
}

/** The pending changes with one more. A set or unset makes the earlier changes to its key unnecessary. */
export function addPendingChange(
    changes: readonly GitConfigChange[],
    change: GitConfigChange,
    snapshot: GitConfigSnapshot
): GitConfigChange[] {
    const replacesEarlier = change.operation.kind === 'set' || change.operation.kind === 'unset'
    const kept = replacesEarlier
        ? changes.filter((earlier) => changeKeyId(earlier) !== changeKeyId(change))
        : changes
    return withoutUnchangedKeys([...kept, change], snapshot)
}

/**
 * The changes still to save after a save that didn't finish. A key of a sent change whose saved values differ from
 * before the save is left out, so that a change that already happened, such as adding a value, can't happen twice.
 */
export function keptAfterPartialSave(
    changes: readonly GitConfigChange[],
    sent: readonly GitConfigChange[],
    before: GitConfigSnapshot,
    after: GitConfigSnapshot
): GitConfigChange[] {
    return changes.filter(
        (change) =>
            !sent.includes(change) ||
            hasSameOrderedValues(
                valuesIn(before, change.name, change.target),
                valuesIn(after, change.name, change.target)
            )
    )
}

export interface PendingLine {
    id: string
    name: string
    /** The values the file holds. */
    previousValues: string[]
    /** The values the file would hold after saving. */
    values: string[]
}

/** One line for each key with pending changes. */
export function pendingLines(
    changes: readonly GitConfigChange[],
    snapshot: GitConfigSnapshot
): PendingLine[] {
    const result = withPendingChanges(snapshot, changes)
    const lines = new Map<string, PendingLine>()
    for (const change of changes) {
        const id = changeKeyId(change)
        lines.set(id, {
            id,
            name: change.name,
            previousValues: valuesIn(snapshot, change.name, change.target),
            values: valuesIn(result, change.name, change.target)
        })
    }
    return [...lines.values()]
}
