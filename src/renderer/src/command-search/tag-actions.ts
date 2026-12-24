import type { Tag } from '../../../shared/repository-types'
import type { PopupMenuItem } from '../popup-menu-item'
import { tagItems } from '../tag-menu-items'
import { menuItemChoice } from './menu-item-choice'
import type { ChoiceAction, SearchAction } from './search-action'
import { stepActions } from './step-action'

const HEADING = 'Tags'

export interface TagActionsState {
    tags: Tag[]
    remote: string | null
    isRunning: boolean
    lockReason: string | null
    showCommit(commitHash: string): void
    push(tagName: string): void
    openDelete(tag: Tag): void
}

export function tagSearchActions({
    tags,
    remote,
    isRunning,
    lockReason,
    showCommit,
    push,
    openDelete
}: TagActionsState): SearchAction[] {
    const itemsOf = (tag: Tag): ReturnType<typeof tagItems> =>
        tagItems(tag.name, {
            remote,
            isRunning,
            onPush: () => push(tag.name),
            onDelete: () => openDelete(tag)
        })

    const choices = (
        id: string,
        directLabel: (tagName: string) => string,
        explanation: string,
        itemOf: (tag: Tag) => PopupMenuItem | null
    ): ChoiceAction[] =>
        tags.flatMap((tag) => {
            const item = itemOf(tag)
            if (item === null) return []
            const details = {
                id: `${id}:${tag.name}`,
                label: tag.name,
                directLabel: directLabel(tag.name),
                names: [tag.name],
                heading: HEADING,
                explanation
            }
            return [menuItemChoice(item, details, lockReason)]
        })

    const show = 'Shows the commit of the tag in History'
    return [
        ...stepActions(
            {
                id: 'show-tag',
                label: "Show a tag's commit…",
                heading: HEADING,
                explanation: show,
                choicePlaceholder: 'Tag to show',
                searchWords: ['git show'],
                isDefaultForName: true
            },
            choices(
                'show-tag',
                (name) => `Show ${name}`,
                show,
                (tag) => ({
                    label: 'Show',
                    preview: null,
                    onSelect: () => showCommit(tag.commitHash)
                })
            )
        ),
        ...stepActions(
            {
                id: 'push-tag',
                label: 'Push a tag…',
                heading: HEADING,
                explanation: `Uploads a tag to ${remote}`,
                choicePlaceholder: 'Tag to push',
                searchWords: ['git push'],
                disabled: isRunning || lockReason !== null,
                note: lockReason ?? undefined
            },
            choices(
                'push-tag',
                (name) => `Push tag ${name}`,
                `Uploads this tag to ${remote}`,
                (tag) => itemsOf(tag).push
            )
        ),
        ...stepActions(
            {
                id: 'delete-tag',
                label: 'Delete a tag…',
                heading: HEADING,
                explanation: 'Deletes a tag, after asking',
                choicePlaceholder: 'Tag to delete',
                searchWords: ['git tag -d'],
                disabled: isRunning
            },
            choices(
                'delete-tag',
                (name) => `Delete tag ${name}…`,
                'Deletes this tag, after asking',
                (tag) => itemsOf(tag).remove
            )
        )
    ]
}
