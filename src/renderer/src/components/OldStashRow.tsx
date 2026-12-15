import { ArchiveRestore } from 'lucide-react'
import type { Commit } from '../../../shared/history-types'
import { shortHashOf } from '../../../shared/short-hash'
import { parseStashSubject } from '../../../shared/stash-subject'
import { HighlightedText } from '../search/SearchHighlight'
import { putBackStashPreview } from '../stash-previews'
import { CommandButton } from './CommandButton'
import { RelativeTime } from './RelativeTime'

interface OldStashRowProps {
    stash: Commit
    isSelected: boolean
    isRunning: boolean
    now: number
    onSelect(): void
    onPutBack(): void
}

export function OldStashRow({
    stash,
    isSelected,
    isRunning,
    now,
    onSelect,
    onPutBack
}: OldStashRowProps): React.JSX.Element {
    return (
        <li className="list-row flex-col items-stretch pr-0" data-selected={isSelected}>
            <button
                className="list-row-select flex-none items-start py-1.5 pr-3 pl-8"
                type="button"
                aria-current={isSelected}
                onClick={onSelect}
            >
                <span className="flex min-w-0 flex-1 flex-col">
                    <span className="line-clamp-2 wrap-anywhere">
                        <HighlightedText text={parseStashSubject(stash.subject).message} />
                    </span>
                    <span className="truncate font-mono text-code text-ink-3">
                        <HighlightedText text={stash.subject} />
                    </span>
                </span>
                <span className="flex w-22.5 flex-none flex-col items-end">
                    <RelativeTime
                        className="max-w-full truncate text-small text-ink-2"
                        timestamp={Date.parse(stash.committerDate)}
                        now={now}
                    />
                    <span className="font-mono text-code text-ink-3">
                        <HighlightedText text={shortHashOf(stash.hash)} mode="prefix" />
                    </span>
                </span>
            </button>
            {isSelected && (
                <div className="flex pr-3 pb-2 pl-10">
                    <CommandButton
                        className="button"
                        preview={putBackStashPreview(stash.hash, stash.subject)}
                        disabled={isRunning}
                        onClick={onPutBack}
                    >
                        <ArchiveRestore className="size-4 flex-none" aria-hidden="true" />
                        <span className="centered-label">Put back in Stashes</span>
                    </CommandButton>
                </div>
            )}
        </li>
    )
}
