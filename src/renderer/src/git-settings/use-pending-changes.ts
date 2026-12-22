import { useCallback, useState, type RefObject } from 'react'
import type {
    DocumentedConfigKey,
    GitConfigChange,
    GitConfigSaveResult,
    GitConfigSnapshot
} from '../../../shared/git-config'
import { isValidConfigKey, matchDocumentedKey } from '../../../shared/git-config-keys'
import { errorMessage } from '../error-message'
import { plainConfigError } from './config-text'
import { addPendingChange, changeKeyId, keptAfterPartialSave, withoutUnchangedKeys } from './pending-changes'
import { plainSettingName } from './plain-setting-name'
import type { RunCommand } from './use-git-config'

export interface PendingChanges {
    changes: GitConfigChange[]
    isSaving: boolean
    /** Why the last save didn't finish. */
    message: string | null
    /** Keeps a change for Save. Returns the message to show when it can't be kept, or null. */
    add(change: GitConfigChange): string | null
    /** Forgets the pending changes to one key of one file. */
    discardKey(change: Pick<GitConfigChange, 'target' | 'name'>): void
    discard(): void
    /** Drops the changes that the settings just read already hold. */
    prune(snapshot: GitConfigSnapshot): void
    save(reload: () => Promise<void>): Promise<void>
}

function saveMessage(
    result: GitConfigSaveResult,
    sent: readonly GitConfigChange[],
    keys: readonly DocumentedConfigKey[]
): string | null {
    switch (result.outcome) {
        case 'saved':
            return null
        case 'declined':
            return "Not saved. The change wasn't approved."
        case 'unavailable':
            return "Not saved. This computer couldn't ask for an administrator's approval."
        case 'failed': {
            if (result.failedChangeIndex === null) return result.message
            const { name } = sent[result.failedChangeIndex]
            const documentedName = matchDocumentedKey(
                name,
                keys.map((key) => key.name)
            )
            return `${plainSettingName(name, documentedName) ?? name}: ${plainConfigError(result.message)}`
        }
    }
}

/** The changes to system settings that wait for Save. */
export function usePendingChanges(
    runCommand: RunCommand | undefined,
    latestSnapshot: RefObject<GitConfigSnapshot | null>,
    keys: readonly DocumentedConfigKey[]
): PendingChanges {
    const [changes, setChanges] = useState<GitConfigChange[]>([])
    const [isSaving, setIsSaving] = useState(false)
    const [message, setMessage] = useState<string | null>(null)

    const add = useCallback(
        (change: GitConfigChange): string | null => {
            if (!isValidConfigKey(change.name)) return "Git doesn't accept that name."
            setMessage(null)
            setChanges((current) => addPendingChange(current, change, latestSnapshot.current!))
            return null
        },
        [latestSnapshot]
    )

    const discardKey = useCallback((discarded: Pick<GitConfigChange, 'target' | 'name'>) => {
        setMessage(null)
        setChanges((current) => current.filter((change) => changeKeyId(change) !== changeKeyId(discarded)))
    }, [])

    const discard = useCallback(() => {
        setMessage(null)
        setChanges([])
    }, [])

    const prune = useCallback((snapshot: GitConfigSnapshot) => {
        setChanges((current) => withoutUnchangedKeys(current, snapshot))
    }, [])

    async function save(reload: () => Promise<void>): Promise<void> {
        const sent = changes
        const before = latestSnapshot.current!
        setIsSaving(true)
        setMessage(null)
        let result: GitConfigSaveResult | null = null
        try {
            result = await window.api.saveSystemGitConfig(sent)
        } catch (error) {
            setMessage(errorMessage(error))
        }
        // One at a time, so each gets its own entry in the command history.
        for (const record of result?.records ?? []) await runCommand?.(async () => record)
        await reload()
        const after = latestSnapshot.current!
        setChanges((current) =>
            result?.outcome === 'saved'
                ? current.filter((change) => !sent.includes(change))
                : keptAfterPartialSave(current, sent, before, after)
        )
        if (result !== null) setMessage(saveMessage(result, sent, keys))
        setIsSaving(false)
    }

    return { changes, isSaving, message, add, discardKey, discard, prune, save }
}
