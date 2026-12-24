import type { Operation } from '../../../shared/repository-types'
import { skipText } from '../operation-text'
import {
    abortOperationPreview,
    continuePreview,
    REMAINING_COMMITS_PREVIEW,
    runAgainPreview,
    skipPreview,
    STOP_PREVIEW
} from '../operation-previews'
import { REMAINING_COMMITS_LABEL } from '../remaining-commits-text'
import type { SearchAction } from './search-action'

// The rows for the buttons of the operation banner, under the banner's title.

export function continueRow(
    heading: string,
    operation: Operation,
    { isDisabled, note }: { isDisabled: boolean; note: string | null },
    onSelect: () => void
): SearchAction {
    return {
        id: 'continue',
        label: 'Continue',
        heading,
        preview: continuePreview(operation),
        searchWords: [`git ${operation.kind} --continue`],
        disabled: isDisabled,
        note: note ?? undefined,
        onSelect
    }
}

export function skipRow(
    heading: string,
    shortHash: string,
    operation: Operation,
    { isDisabled, note }: { isDisabled: boolean; note: string | null },
    onSelect: () => void
): SearchAction {
    return {
        id: 'skip',
        label: skipText(shortHash, operation).label,
        heading,
        preview: skipPreview(shortHash, operation),
        searchWords: ['git rebase --skip'],
        disabled: isDisabled,
        note: note ?? undefined,
        onSelect
    }
}

export function abortRow(
    heading: string,
    operation: Operation,
    { isDisabled, note }: { isDisabled: boolean; note: string | null },
    onSelect: () => void
): SearchAction {
    return {
        id: 'abort',
        label: `Abort ${operation.kind}`,
        heading,
        preview: abortOperationPreview(operation),
        searchWords: [`git ${operation.kind} --abort`, `cancel ${operation.kind}`],
        disabled: isDisabled,
        note: note ?? undefined,
        onSelect
    }
}

export function remainingCommitsRow(
    heading: string,
    isDisabled: boolean,
    onSelect: () => void
): SearchAction {
    return {
        id: 'remaining-commits',
        label: REMAINING_COMMITS_LABEL,
        heading,
        preview: REMAINING_COMMITS_PREVIEW,
        searchWords: ['git rebase --edit-todo'],
        disabled: isDisabled,
        onSelect
    }
}

export function runAgainRow(
    heading: string,
    command: string,
    { isDisabled, note }: { isDisabled: boolean; note: string | null },
    onSelect: () => void
): SearchAction {
    return {
        id: 'run-again',
        label: 'Run again',
        heading,
        preview: runAgainPreview(command),
        searchWords: ['git rebase --continue', 'retry command'],
        disabled: isDisabled,
        note: note ?? undefined,
        onSelect
    }
}

export function showOutputRow(heading: string, onSelect: () => void): SearchAction {
    return {
        id: 'show-output',
        label: 'Show output',
        heading,
        preview: null,
        explanation: 'Shows what the command printed',
        searchWords: ['command output'],
        onSelect
    }
}

export function stopCommandRow(heading: string, onSelect: () => void): SearchAction {
    return {
        id: 'stop-command',
        label: 'Stop command',
        heading,
        preview: STOP_PREVIEW,
        searchWords: ['cancel command'],
        onSelect
    }
}
