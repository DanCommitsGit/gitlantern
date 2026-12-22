import { HighlightedText } from '../search/SearchHighlight'
import { ConfigKeyHelp } from './ConfigKeyHelp'

/** A key's name, which shows git's description of the key while hovered over or focused. */
export function ConfigKeyLabel({
    name,
    documentedName,
    className
}: {
    name: string
    documentedName: string | null
    className: string
}): React.JSX.Element {
    return (
        <ConfigKeyHelp keyName={documentedName ?? name}>
            <span className={`w-fit font-mono break-all ${className}`} tabIndex={0}>
                <HighlightedText text={name} />
            </span>
        </ConfigKeyHelp>
    )
}
