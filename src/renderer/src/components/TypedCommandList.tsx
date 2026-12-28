import { Autocomplete } from '@base-ui/react/autocomplete'
import type { ActionGroup } from '../command-search/match-actions'
import type { SearchAction } from '../command-search/search-action'
import type { Suggestion } from '../../../shared/typed-command/suggestion-types'
import { oneLine } from '../typed-command/typed-line-text'
import { RunningLabel } from './RunningLabel'

const KEY_HINT = 'centered-label ml-auto flex-none text-small text-ink-3'

/** The rows of git mode: a view, Run, the app's buttons for the same command, and suggestions. */
export function TypedCommandList({
    tabRow,
    onChoose
}: {
    // The suggestion Tab fills in.
    tabRow: Suggestion | null
    onChoose(row: SearchAction): void
}): React.JSX.Element {
    return (
        <Autocomplete.List className="max-h-96 min-h-0 overflow-auto">
            {(group: ActionGroup) => (
                <Autocomplete.Group key={group.value} items={group.items}>
                    {group.value !== 'run' && group.value !== 'buttons' && (
                        <Autocomplete.GroupLabel className="menu-group-label">
                            {group.value}
                        </Autocomplete.GroupLabel>
                    )}
                    <Autocomplete.Collection>
                        {(row: SearchAction) => (
                            <Autocomplete.Item
                                key={row.id}
                                value={row}
                                disabled={row.disabled}
                                className="menu-item gap-3 data-disabled:cursor-default data-disabled:text-ink-3"
                                onClick={() => onChoose(row)}
                            >
                                <RowContent row={row} tabRow={tabRow} />
                            </Autocomplete.Item>
                        )}
                    </Autocomplete.Collection>
                </Autocomplete.Group>
            )}
        </Autocomplete.List>
    )
}

function RowContent({ row, tabRow }: { row: SearchAction; tabRow: Suggestion | null }): React.JSX.Element {
    const { typedLine } = row
    if (typedLine === undefined) return <span className="centered-label">{row.label}</span>
    if (typedLine.kind === 'view') {
        return (
            <>
                <span className="centered-label">{row.label}</span>
                <kbd className={KEY_HINT}>Enter</kbd>
            </>
        )
    }
    if (typedLine.kind === 'run') {
        return (
            <>
                {typedLine.isChecking ? (
                    <span className="flex flex-none items-center gap-1.5">
                        <RunningLabel label="Checking…" />
                    </span>
                ) : (
                    <span className="centered-label flex-none font-semibold">Run</span>
                )}
                <span className="centered-label font-mono text-code">{oneLine(row.label)}</span>
                {typedLine.hasEnterHint && <kbd className={KEY_HINT}>Enter</kbd>}
            </>
        )
    }
    return (
        <>
            <span className="centered-label max-w-[70%] flex-none font-mono text-code">
                {oneLine(row.label)}
            </span>
            <span className="centered-label text-small text-ink-3">{row.explanation}</span>
            {typedLine.suggestion === tabRow && <kbd className={KEY_HINT}>Tab</kbd>}
        </>
    )
}
