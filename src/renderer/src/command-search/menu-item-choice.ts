import type { PopupMenuItem } from '../popup-menu-item'
import { lockReasonOf } from '../repository-lock'
import type { ChoiceAction } from './search-action'

export type ChoiceDetails = Pick<
    ChoiceAction,
    'id' | 'label' | 'directLabel' | 'names' | 'heading' | 'explanation' | 'commandsWithoutName'
>

/** A choice that runs a menu item, greyed out whenever the item is in its menu. */
export function menuItemChoice(
    item: PopupMenuItem,
    details: ChoiceDetails,
    lockReason: string | null
): ChoiceAction {
    const note = lockReasonOf(lockReason, item.preview?.typedCommand ?? null)
    return {
        ...details,
        preview: item.preview,
        disabled: item.disabled || note !== null,
        note: note ?? undefined,
        onSelect: item.onSelect
    }
}
