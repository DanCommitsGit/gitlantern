import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import type { Stash } from '../../../shared/repository-types'
import { StashRow } from './StashRow'

interface StashListProps {
    stashes: Stash[]
    initialIsCollapsed: boolean
    onShow(stash: Stash): void
}

export function StashList({ stashes, initialIsCollapsed, onShow }: StashListProps): React.JSX.Element {
    const [isCollapsed, setIsCollapsed] = useState(initialIsCollapsed)
    const Chevron = isCollapsed ? ChevronRight : ChevronDown

    function toggle(): void {
        setIsCollapsed(!isCollapsed)
        void window.api.saveStashListCollapsed(!isCollapsed)
    }

    return (
        <>
            <div className="flex items-center gap-2 pt-3 pr-1.5 pb-1 pl-3">
                <button
                    className="flex flex-1 cursor-pointer items-center gap-1.5 text-left text-label text-ink-2"
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={toggle}
                >
                    <Chevron className="size-4 flex-none" aria-hidden="true" />
                    Stashes
                </button>
            </div>
            {!isCollapsed && stashes.length === 0 && (
                <p className="py-0.5 pr-3 pl-8.5 text-small text-ink-2">No stashes</p>
            )}
            {!isCollapsed &&
                stashes.map((stash) => (
                    <StashRow key={stash.hash} stash={stash} onShow={() => onShow(stash)} />
                ))}
        </>
    )
}
