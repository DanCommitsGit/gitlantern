import { HighlightedText } from '../search/SearchHighlight'
import { ConfigKeyLabel } from './ConfigKeyLabel'
import { plainSettingName } from './plain-setting-name'

/** A setting's plain name with git's key beside it, or only the key when the setting has no name. */
export function SettingName({
    keyName,
    documentedName,
    nameId
}: {
    keyName: string
    documentedName: string | null
    /** The id of the element holding the plain name. */
    nameId?: string
}): React.JSX.Element {
    const plainName = plainSettingName(keyName, documentedName)
    if (plainName === undefined) {
        return <ConfigKeyLabel name={keyName} documentedName={documentedName} className="text-code" />
    }
    return (
        <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium" id={nameId}>
                <HighlightedText text={plainName} />
            </span>
            <ConfigKeyLabel
                name={keyName}
                documentedName={documentedName}
                className="text-small text-ink-3"
            />
        </div>
    )
}
