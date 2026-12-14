export const SIDE_MARK_WIDTH = 20

/** Marks a commit that is only in one of the two compared branches. */
export function SideMark({ name, arrow }: { name: string; arrow: string }): React.JSX.Element {
    return (
        <span
            className="flex-none text-center text-ink-2"
            style={{ width: SIDE_MARK_WIDTH }}
            title={`Only in ${name}`}
        >
            <span aria-hidden="true">{arrow}</span>
            <span className="sr-only">Only in {name}</span>
        </span>
    )
}
