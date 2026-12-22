import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type {
    ConfigFileScope,
    DocumentedConfigKey,
    GitConfigChange,
    GitConfigOperation,
    GitConfigSnapshot,
    GitConfigTarget
} from '../../../shared/git-config'
import { normalizeConfigKey } from '../../../shared/git-config-keys'
import { errorMessage } from '../error-message'
import { hasSameValues, planRevert } from './config-revert'
import { plainConfigError } from './config-text'
import { changeKeyId, needsAdministrator, valuesIn, withPendingChanges } from './pending-changes'
import { usePendingChanges, type PendingChanges } from './use-pending-changes'

/** Runs a command that changes the open repository, so its command goes in the history and the repository is read again. */
export type RunCommand = (command: () => Promise<CommandRecord | null>) => Promise<CommandRecord | null>

interface ChangedKey {
    name: string
    scope: ConfigFileScope
    target: GitConfigTarget
    /** The key's values in the file when the dialog opened. */
    originalValues: string[]
}

export interface GitConfig {
    /** The settings as they would be after saving the pending changes. */
    snapshot: GitConfigSnapshot | null
    /** The settings the files hold. */
    savedSnapshot: GitConfigSnapshot | null
    pending: PendingChanges
    savePending(): Promise<void>
    needsAdministrator(target: GitConfigTarget): boolean
    keys: DocumentedConfigKey[]
    /** Git's message when reading the settings failed. */
    loadError: string | null
    write(scope: ConfigFileScope, change: GitConfigChange): Promise<string | null>
    isChanged(scope: ConfigFileScope, name: string): boolean
    revert(scope: ConfigFileScope, name: string): Promise<string | null>
}

/** Reads the git settings when the dialog opens and when its window gets focus, and writes changes to them. */
export function useGitConfig(runCommand: RunCommand | undefined): GitConfig {
    const [snapshot, setSnapshot] = useState<GitConfigSnapshot | null>(null)
    const [keys, setKeys] = useState<DocumentedConfigKey[]>([])
    const [loadError, setLoadError] = useState<string | null>(null)
    // What a key was before it was first changed here, by file and name.
    const changedKeys = useRef(new Map<string, ChangedKey>())
    const latestSnapshot = useRef<GitConfigSnapshot | null>(null)
    const pending = usePendingChanges(runCommand, latestSnapshot, keys)
    const { prune, add, discardKey } = pending

    const load = useCallback(
        () =>
            Promise.all([window.api.readGitConfig(), window.api.readGitConfigKeys()]).then(
                ([nextSnapshot, nextKeys]) => {
                    latestSnapshot.current = nextSnapshot
                    prune(nextSnapshot)
                    setSnapshot(nextSnapshot)
                    setKeys(nextKeys)
                    setLoadError(null)
                },
                (error) => setLoadError(errorMessage(error))
            ),
        [prune]
    )

    useEffect(() => {
        void load()
        // The files may have been edited in another app.
        const reload = (): void => void load()
        window.addEventListener('focus', reload)
        return () => window.removeEventListener('focus', reload)
    }, [load])

    const shownSnapshot = useMemo(
        () => snapshot && withPendingChanges(snapshot, pending.changes),
        [snapshot, pending.changes]
    )

    const run = useCallback(
        async (change: GitConfigChange): Promise<string | null> => {
            let thrown: unknown = null
            const command = async (): Promise<CommandRecord> => {
                try {
                    return await window.api.changeGitConfig(change)
                } catch (error) {
                    thrown = error
                    throw error
                }
            }
            const record =
                runCommand === undefined ? await command().catch(() => null) : await runCommand(command)
            await load()
            if (record === null) return thrown === null ? "Couldn't make that change." : errorMessage(thrown)
            return record.exitCode === 0 ? null : plainConfigError(record.output)
        },
        [load, runCommand]
    )

    const write = useCallback(
        (scope: ConfigFileScope, change: GitConfigChange): Promise<string | null> => {
            const name = normalizeConfigKey(change.name)
            const id = changeKeyId(change)
            if (!changedKeys.current.has(id)) {
                changedKeys.current.set(id, {
                    name,
                    scope,
                    target: change.target,
                    originalValues: valuesIn(latestSnapshot.current, name, change.target)
                })
            }
            const isAlreadyPending = pending.changes.some((earlier) => changeKeyId(earlier) === id)
            if (isAlreadyPending || needsAdministrator(latestSnapshot.current, change.target)) {
                return Promise.resolve(add(change))
            }
            return run(change)
        },
        [run, add, pending.changes]
    )

    const changedIn = useCallback(
        (scope: ConfigFileScope, name: string): ChangedKey[] =>
            [...changedKeys.current.values()].filter(
                (changed) =>
                    changed.scope === scope &&
                    changed.name === name &&
                    !hasSameValues(changed.originalValues, valuesIn(shownSnapshot, name, changed.target))
            ),
        [shownSnapshot]
    )

    const revert = useCallback(
        async (scope: ConfigFileScope, name: string): Promise<string | null> => {
            for (const changed of changedIn(scope, name)) {
                const operations: GitConfigOperation[] = planRevert(
                    changed.originalValues,
                    valuesIn(latestSnapshot.current, name, changed.target)
                )
                const isPendingFile = needsAdministrator(latestSnapshot.current, changed.target)
                if (isPendingFile) discardKey({ target: changed.target, name })
                for (const operation of operations) {
                    const change = { target: changed.target, name, operation }
                    const message = isPendingFile ? add(change) : await run(change)
                    if (message !== null) return message
                }
            }
            return null
        },
        [changedIn, run, add, discardKey]
    )

    return {
        snapshot: shownSnapshot,
        savedSnapshot: snapshot,
        pending,
        savePending: () => pending.save(load),
        needsAdministrator: (target) => needsAdministrator(snapshot, target),
        keys,
        loadError,
        write,
        isChanged: (scope, name) => changedIn(scope, name).length > 0,
        revert
    }
}
