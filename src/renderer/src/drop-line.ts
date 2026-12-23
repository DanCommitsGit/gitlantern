// The line that marks where dragged rows would land, on the row next to that place.

export type DropLine = 'above' | 'below' | null

export const DROP_LINE_CLASS = {
    above: 'shadow-[inset_0_2px_0_var(--color-ink)]',
    below: 'shadow-[inset_0_-2px_0_var(--color-ink)]'
}
