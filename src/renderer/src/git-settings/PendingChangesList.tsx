import { matchDocumentedKey, maskedConfigValue } from '../../../shared/git-config-keys'
import { valueText } from './config-text'
import type { PendingLine } from './pending-changes'
import { plainSettingName } from './plain-setting-name'

function valuesText(name: string, values: readonly string[]): string {
    if (values.length === 0) return 'Not set'
    return values.map((value) => valueText(maskedConfigValue(name, value))).join(', ')
}

/** Each setting with unsaved changes, as its old and new value. */
export function PendingChangesList({
    lines,
    documentedNames
}: {
    lines: readonly PendingLine[]
    documentedNames: readonly string[]
}): React.JSX.Element {
    return (
        <ul className="flex max-h-32 flex-col gap-1 overflow-auto text-small wrap-anywhere">
            {lines.map(({ id, name, previousValues, values }) => (
                <li key={id} className="flex items-baseline gap-3">
                    <span className="w-48 flex-none font-medium">
                        {plainSettingName(name, matchDocumentedKey(name, documentedNames)) ?? name}
                    </span>
                    <span className="min-w-0 flex-1 font-mono text-code">
                        <span className="text-ink-2">{valuesText(name, previousValues)}</span> →{' '}
                        {valuesText(name, values)}
                    </span>
                </li>
            ))}
        </ul>
    )
}
