/** The items picked in one list, and the item a Shift pick starts from. */
export interface ListPick {
    items: ReadonlySet<string>
    anchor: string | null
}

export interface PickModifiers {
    // Ctrl, or Cmd on macOS: adds the item, or takes a picked item out.
    toggle: boolean
    // Shift: picks every item from the anchor to this one.
    range: boolean
}

/** The items of `orderedItems` that are picked, in that order. A picked item that isn't listed is left out. */
export function pickedAmong(orderedItems: readonly string[], items: ReadonlySet<string>): string[] {
    return orderedItems.filter((orderedItem) => items.has(orderedItem))
}

/** The picked files of a list, from the files it shows. Menus and actions on a pick take their files from this. */
export function pickedFilesAmong<File extends { path: string }>(
    shownFiles: readonly File[],
    isPicked: (path: string) => boolean
): File[] {
    return shownFiles.filter((file) => isPicked(file.path))
}

/**
 * Picks `item` in a list showing `orderedItems`. `shownItem` in the result is the item whose details to show, which is
 * always one of the picked items.
 */
export function pickListItem(
    orderedItems: readonly string[],
    current: ListPick,
    item: string,
    { toggle, range }: PickModifiers
): ListPick & { shownItem: string } {
    if (range && current.anchor !== null && orderedItems.includes(current.anchor)) {
        const ends = [orderedItems.indexOf(current.anchor), orderedItems.indexOf(item)].sort((a, b) => a - b)
        return {
            items: new Set(orderedItems.slice(ends[0], ends[1] + 1)),
            anchor: current.anchor,
            shownItem: item
        }
    }
    if (!toggle) return { items: new Set([item]), anchor: item, shownItem: item }

    const items = new Set(pickedAmong(orderedItems, current.items))
    // The only picked item stays picked, so there are always details to show.
    if (items.has(item) && items.size > 1) {
        items.delete(item)
        const shownItem = orderedItems.findLast((orderedItem) => items.has(orderedItem)) as string
        return { items, anchor: shownItem, shownItem }
    }
    items.add(item)
    return { items, anchor: item, shownItem: item }
}
