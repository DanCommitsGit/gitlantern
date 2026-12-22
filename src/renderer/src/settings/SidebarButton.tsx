import type { LucideIcon } from 'lucide-react'
import { HighlightedText } from '../search/SearchHighlight'

interface SidebarButtonProps {
    name: string
    icon?: LucideIcon
    /** Shown at the right end. */
    count?: number
    isCurrent: boolean
    /** Greys the name out, for a section that shows none of the search results. */
    isUnmatched: boolean
    onClick(): void
}

/** A section in the sidebar of a settings dialog. */
export function SidebarButton({
    name,
    icon: Icon,
    count,
    isCurrent,
    isUnmatched,
    onClick
}: SidebarButtonProps): React.JSX.Element {
    return (
        <button
            className="flex min-h-7.5 cursor-pointer items-center gap-2 rounded-md px-2 text-left font-medium text-ink-2 hover:bg-hover aria-[current=page]:bg-selected aria-[current=page]:font-semibold aria-[current=page]:text-ink data-[unmatched]:text-ink-3"
            type="button"
            aria-current={isCurrent ? 'page' : undefined}
            data-unmatched={isUnmatched ? '' : undefined}
            onClick={onClick}
        >
            {Icon !== undefined && <Icon className="size-4 flex-none" aria-hidden="true" />}
            <span className="centered-label flex-1">
                <HighlightedText text={name} />
            </span>
            {count !== undefined && <span className="text-small text-ink-3">{count}</span>}
        </button>
    )
}
