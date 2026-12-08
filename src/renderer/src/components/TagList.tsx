import { ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import type { Tag } from '../../../shared/repository-types'
import { ShortcutTooltip } from './ShortcutTooltip'
import { TagRow } from './TagRow'

interface TagListProps {
    tags: Tag[]
    remote: string | null
    initialIsCollapsed: boolean
    // False in a repository without commits, which has nothing to tag.
    canCreate: boolean
    isRunning: boolean
    onNewTag(): void
    onShowCommit(commitHash: string): void
    onPush(tagName: string): void
    onDelete(tag: Tag): void
}

export function TagList({
    tags,
    remote,
    initialIsCollapsed,
    canCreate,
    isRunning,
    onNewTag,
    onShowCommit,
    onPush,
    onDelete
}: TagListProps): React.JSX.Element {
    const [isCollapsed, setIsCollapsed] = useState(initialIsCollapsed)
    const Chevron = isCollapsed ? ChevronRight : ChevronDown

    function toggle(): void {
        setIsCollapsed(!isCollapsed)
        void window.api.saveTagListCollapsed(!isCollapsed)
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
                    Tags
                </button>
                <ShortcutTooltip command="newTag">
                    <button
                        className="button button-quiet min-h-6 px-1.5"
                        type="button"
                        aria-label="New tag"
                        disabled={!canCreate || isRunning}
                        onClick={onNewTag}
                    >
                        <Plus className="size-4" aria-hidden="true" />
                        New
                    </button>
                </ShortcutTooltip>
            </div>
            {!isCollapsed &&
                tags.map((tag) => (
                    <TagRow
                        key={tag.name}
                        tag={tag}
                        remote={remote}
                        isRunning={isRunning}
                        onShowCommit={() => onShowCommit(tag.commitHash)}
                        onPush={() => onPush(tag.name)}
                        onDelete={() => onDelete(tag)}
                    />
                ))}
        </>
    )
}
