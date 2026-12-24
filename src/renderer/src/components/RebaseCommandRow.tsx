import { Feedback } from '@dnd-kit/dom'
import { PointerSensor, useDraggable } from '@dnd-kit/react'
import { GripVertical, SquareTerminal } from 'lucide-react'
import type { MouseEvent } from 'react'
import { shortHashOf } from '../../../shared/short-hash'
import { DROP_LINE_CLASS, type DropLine } from '../drop-line'
import type { ListLine } from '../rebase-list-lines'
import { DismissButton } from './DismissButton'

interface RebaseCommandRowProps {
    line: Extract<ListLine, { kind: 'command' }>
    isSelected: boolean
    // Being dragged.
    isMoving: boolean
    isLocked: boolean
    dropLine: DropLine
    top: number
    height: number
    onClick(event: MouseEvent): void
    onRemove(): void
}

// What a command added to the list says about where it runs.
function placeText({ afterHash, isSkipped }: { afterHash: string | null; isSkipped: boolean }): string {
    if (afterHash === null) return 'runs first'
    const shortHash = shortHashOf(afterHash)
    return isSkipped ? `won't run: ${shortHash} is dropped` : `after ${shortHash}`
}

/**
 * A row of the list that isn't a commit. A command added to the list can be moved, changed and removed, and an `exec`
 * line of git's list changed and removed.
 */
export function RebaseCommandRow({
    line,
    isSelected,
    isMoving,
    isLocked,
    dropLine,
    top,
    height,
    onClick,
    onRemove
}: RebaseCommandRowProps): React.JSX.Element {
    const { commitHash: id, text, command, added } = line
    const isMovable = added !== undefined && !isLocked
    const { ref, handleRef } = useDraggable({
        id,
        disabled: !isMovable,
        sensors: [PointerSensor],
        plugins: [Feedback.configure({ feedback: 'none' })]
    })
    return (
        <li
            // The draggable marks a disabled element as disabled for screen readers, and an `exec` line, which can't be moved, can be selected.
            ref={isMovable ? ref : undefined}
            className={`list-row absolute inset-x-0 gap-1 overflow-hidden pr-1 pl-1 ${isMoving ? 'opacity-45' : ''} ${
                dropLine === null ? '' : DROP_LINE_CLASS[dropLine]
            }`}
            style={{ top, height }}
            data-selected={isSelected}
            data-rebase-hash={id}
        >
            {added === undefined ? (
                <span className="w-5 flex-none" />
            ) : (
                <button
                    ref={handleRef}
                    className="flex w-5 flex-none cursor-grab touch-none justify-center self-stretch text-ink-3"
                    type="button"
                    tabIndex={-1}
                    aria-label="Move the command"
                >
                    <GripVertical className="size-4 self-center" aria-hidden="true" />
                </button>
            )}
            {/* As wide as a commit row's action button. */}
            <span className="flex w-21 flex-none items-center gap-1.5 pl-1.5 text-ink-3">
                <SquareTerminal className="size-4 flex-none" aria-hidden="true" />
                {command !== undefined && 'Run'}
            </span>
            <button
                className="list-row-select self-stretch py-0 pr-3 pl-1 whitespace-nowrap"
                type="button"
                aria-current={isSelected}
                data-rebase-row={id}
                onClick={onClick}
            >
                <span
                    className={`min-w-0 flex-1 truncate font-mono text-code ${
                        command === undefined
                            ? 'text-ink-3'
                            : added?.isSkipped
                              ? 'text-ink-3 line-through'
                              : ''
                    }`}
                >
                    {text}
                </span>
                {added !== undefined && (
                    <span className="min-w-0 flex-none truncate text-small text-ink-3">
                        {placeText(added)}
                    </span>
                )}
            </button>
            {command !== undefined && (
                <DismissButton label="Remove the command" disabled={isLocked} onClick={onRemove} />
            )}
        </li>
    )
}
