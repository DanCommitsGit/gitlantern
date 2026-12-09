import { Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Remote } from '../../../shared/repository-types'
import type { RemoteUrlRule } from '../../../shared/settings'
import { EMPTY_SIMPLE_FIELDS, simpleRuleExpression } from '../remote-urls/simple-rule'
import { RemoteUrlRuleEditor } from './RemoteUrlRuleEditor'
import { useSettings } from './settings-context'

export function RemoteUrlRules({ labelId }: { labelId: string }): React.JSX.Element {
    const { settings, saveSetting } = useSettings()
    // Edited here and saved when focus leaves the rules or Settings closes, so typing doesn't save every key.
    const [rules, setRules] = useState(settings.remoteUrlRules)
    const unsavedRules = useRef<RemoteUrlRule[] | null>(null)
    // The open repository's remotes, to test the rules on, or null when no repository is open.
    const [remotes, setRemotes] = useState<Remote[] | null>(null)

    useEffect(() => {
        void window.api.readRemotes().then(setRemotes, () => setRemotes(null))
    }, [])

    // Closing Settings removes the fields without moving focus out of them.
    useEffect(
        () => () => {
            if (unsavedRules.current !== null) saveSetting('remoteUrlRules', unsavedRules.current)
        },
        [saveSetting]
    )

    function saveRules(nextRules: RemoteUrlRule[]): void {
        setRules(nextRules)
        unsavedRules.current = null
        saveSetting('remoteUrlRules', nextRules)
    }

    function changeRule(index: number, rule: RemoteUrlRule): void {
        const nextRules = rules.map((current, currentIndex) => (currentIndex === index ? rule : current))
        setRules(nextRules)
        unsavedRules.current = nextRules
    }

    return (
        <div
            className="flex flex-col gap-2.5"
            role="group"
            aria-labelledby={labelId}
            onBlur={(event) => {
                if (unsavedRules.current !== null && !event.currentTarget.contains(event.relatedTarget)) {
                    saveRules(unsavedRules.current)
                }
            }}
        >
            {rules.map((rule, index) => (
                <RemoteUrlRuleEditor
                    // Rules have no id, and their text changes as it is typed.
                    key={index}
                    rule={rule}
                    remotes={remotes}
                    onChange={(nextRule) => changeRule(index, nextRule)}
                    onRemove={() => saveRules(rules.filter((_rule, ruleIndex) => ruleIndex !== index))}
                />
            ))}
            <div>
                <button
                    className="button"
                    type="button"
                    onClick={() =>
                        saveRules([
                            ...rules,
                            { name: '', expression: simpleRuleExpression(EMPTY_SIMPLE_FIELDS) }
                        ])
                    }
                >
                    <Plus className="size-4" aria-hidden="true" />
                    <span className="centered-label">Add rule</span>
                </button>
            </div>
        </div>
    )
}
