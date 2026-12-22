import type { GitConfigEntry } from '../../../shared/git-config'
import { TextTooltip } from '../components/TextTooltip'
import { fileNameOf } from './config-text'

/** Names the include file a value is in. Shows nothing for a value in the tab's own file. */
export function IncludedFileSource({ entry }: { entry: GitConfigEntry }): React.JSX.Element | null {
    if (!entry.isIncluded || entry.file === null) return null
    return (
        <TextTooltip text={entry.file}>
            <span className="w-fit text-small text-ink-2" tabIndex={0}>
                from {fileNameOf(entry.file)}
            </span>
        </TextTooltip>
    )
}
