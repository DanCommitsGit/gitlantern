import { SquareTerminal } from 'lucide-react'
import { DROP_LINE_CLASS, type DropLine } from '../drop-line'

interface RebaseCommandRowProps {
    id: string
    // The line as git's list has it, such as "exec npm test".
    text: string
    dropLine: DropLine
    top: number
    height: number
}

/** A line of git's list that isn't a commit. It can't be moved or changed. */
export function RebaseCommandRow({
    id,
    text,
    dropLine,
    top,
    height
}: RebaseCommandRowProps): React.JSX.Element {
    return (
        <li
            className={`list-row absolute inset-x-0 gap-1 overflow-hidden pr-0 pl-1 ${
                dropLine === null ? '' : DROP_LINE_CLASS[dropLine]
            }`}
            style={{ top, height }}
            data-rebase-hash={id}
        >
            {/* As wide as a commit row's handle and action button together. */}
            <span className="flex w-27 flex-none pl-0.5">
                <SquareTerminal className="size-4 text-ink-3" aria-hidden="true" />
            </span>
            <button
                className="list-row-select self-stretch py-0 pr-3 pl-1 whitespace-nowrap"
                type="button"
                data-rebase-row={id}
            >
                <span className="min-w-0 flex-1 truncate font-mono text-code text-ink-3">{text}</span>
            </button>
        </li>
    )
}
