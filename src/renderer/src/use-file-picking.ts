import { useState, type KeyboardEvent, type MouseEvent } from 'react'
import { pickListItem, type ListPick, type PickModifiers } from './list-picking'

export interface FilePicking {
    // In the order the list shows them. Empty when the shown diff belongs to another list.
    pickedPaths: string[]
    isPicked(path: string): boolean
    onRowClick(event: MouseEvent, path: string): void
    // Shift+Up and Shift+Down extend the pick. Every row's button needs `data-file-row`.
    onRowKeyDown(event: KeyboardEvent<HTMLElement>, path: string): void
}

/**
 * Which files of one list are picked. `shownPath` is the list's file whose diff is shown, or null, and `show` shows
 * another one. If the shown file isn't in the pick, the pick becomes that file.
 */
export function useFilePicking(
    orderedPaths: readonly string[],
    shownPath: string | null,
    show: (path: string) => void
): FilePicking {
    const [stored, setStored] = useState<ListPick>({ items: new Set(), anchor: null })
    const current: ListPick =
        shownPath !== null && stored.items.has(shownPath)
            ? stored
            : { items: new Set(shownPath === null ? [] : [shownPath]), anchor: shownPath }
    const pickedPaths = orderedPaths.filter((path) => current.items.has(path))

    function pick(path: string, modifiers: PickModifiers): void {
        const result = pickListItem(orderedPaths, current, path, modifiers)
        setStored(result)
        show(result.shownItem)
    }

    return {
        pickedPaths,
        isPicked: (path) => current.items.has(path),
        onRowClick: (event, path) =>
            pick(path, { toggle: event.ctrlKey || event.metaKey, range: event.shiftKey }),
        onRowKeyDown: (event, path) => {
            const step = { ArrowUp: -1, ArrowDown: 1 }[event.key]
            if (!event.shiftKey || step === undefined) return
            event.preventDefault()
            const index = orderedPaths.indexOf(path) + step
            if (index < 0 || index >= orderedPaths.length) return
            pick(orderedPaths[index], { toggle: false, range: true })
            event.currentTarget
                .closest('ul')
                ?.querySelectorAll<HTMLElement>('[data-file-row]')
                [index]?.focus()
        }
    }
}
