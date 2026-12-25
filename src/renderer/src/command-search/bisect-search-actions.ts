import type { BisectStep } from '../../../shared/gitlantern-api'
import type { BisectButton } from '../bisect-text'
import type { SearchAction } from './search-action'

interface BisectRowState {
    isDisabled: boolean
    note: string | null
    onPress(step: BisectStep): void
    // Null before the first bad commit is found.
    onShowCommit: (() => void) | null
}

/** The rows for the buttons of the bisect banner, under the banner's title. */
export function bisectRows(
    heading: string,
    buttons: readonly BisectButton[],
    { isDisabled, note, onPress, onShowCommit }: BisectRowState
): SearchAction[] {
    const rows: SearchAction[] = buttons.map(({ step, label, preview, blockedReason }) => ({
        id: `bisect-${step}`,
        label,
        heading,
        preview,
        searchWords: [preview.typedCommand, 'bisect'],
        disabled: isDisabled || blockedReason !== null,
        note: note ?? blockedReason ?? undefined,
        onSelect: () => onPress(step)
    }))
    if (onShowCommit === null) return rows
    const showCommit: SearchAction = {
        id: 'bisect-show-commit',
        label: 'Show commit',
        heading,
        preview: null,
        explanation: 'Selects the commit in History',
        searchWords: ['bisect'],
        onSelect: onShowCommit
    }
    return [showCommit, ...rows]
}
