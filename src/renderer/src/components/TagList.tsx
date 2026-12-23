import { Plus, Tag as TagIcon } from 'lucide-react'
import type { Tag } from '../../../shared/repository-types'
import { ShortcutTooltip } from './ShortcutTooltip'
import { SidebarSection } from './SidebarSection'
import { TagRow } from './TagRow'
import { RepositoryChangeButton } from './RepositoryChangeButton'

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
    return (
        <SidebarSection
            title="Tags"
            icon={TagIcon}
            initialIsCollapsed={initialIsCollapsed}
            saveCollapsed={window.api.saveTagListCollapsed}
            actions={
                <ShortcutTooltip command="newTag">
                    <RepositoryChangeButton
                        className="button button-quiet min-h-6 px-1.5"
                        aria-label="New tag"
                        disabled={!canCreate || isRunning}
                        onClick={onNewTag}
                    >
                        <Plus className="size-4" aria-hidden="true" />
                        <span className="centered-label">New</span>
                    </RepositoryChangeButton>
                </ShortcutTooltip>
            }
        >
            {tags.map((tag) => (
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
        </SidebarSection>
    )
}
