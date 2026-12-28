import { Autocomplete } from '@base-ui/react/autocomplete'
import type { ActionGroup } from '../command-search/match-actions'
import type { SearchAction } from '../command-search/search-action'
import { HighlightedText } from '../search/SearchHighlight'
import { shortcutText } from '../shortcut-text'
import { useNow } from '../use-now'
import { CommitRowDetail } from './CommitRowDetail'

/** The rows of Search commands under their headings. */
export function CommandSearchList({
    isDisabled,
    onChoose
}: {
    isDisabled(action: SearchAction): boolean | undefined
    onChoose(action: SearchAction): void
}): React.JSX.Element {
    const now = useNow()
    return (
        <Autocomplete.List className="max-h-96 overflow-auto">
            {(group: ActionGroup) => (
                <Autocomplete.Group key={group.value} items={group.items}>
                    {group.value !== '' && (
                        <Autocomplete.GroupLabel className="menu-group-label truncate">
                            {group.value}
                        </Autocomplete.GroupLabel>
                    )}
                    <Autocomplete.Collection>
                        {(action: SearchAction) => (
                            <Autocomplete.Item
                                key={action.id}
                                value={action}
                                disabled={isDisabled(action)}
                                className="menu-item justify-between gap-6 data-disabled:cursor-default data-disabled:text-ink-3"
                                onClick={() => onChoose(action)}
                            >
                                <span className="centered-label">
                                    <HighlightedText text={action.label} />
                                </span>
                                {action.commit && <CommitRowDetail commit={action.commit} now={now} />}
                                {action.accelerator && (
                                    <span className="centered-label flex-none font-mono text-small text-ink-3">
                                        {shortcutText(action.accelerator, window.api.platform)}
                                    </span>
                                )}
                            </Autocomplete.Item>
                        )}
                    </Autocomplete.Collection>
                </Autocomplete.Group>
            )}
        </Autocomplete.List>
    )
}
