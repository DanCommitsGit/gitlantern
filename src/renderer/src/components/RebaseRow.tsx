import { Feedback } from '@dnd-kit/dom'
import { PointerSensor, useDraggable } from '@dnd-kit/react'
import { ChevronDown, GitMerge, GripVertical, Pause } from 'lucide-react'
import type { MouseEvent } from 'react'
import type { RebaseAction, RebaseListRow } from '../../../shared/rebase-list'
import { shortHashOf } from '../../../shared/short-hash'
import type { BranchMenu } from '../branch-menu-items'
import { DROP_LINE_CLASS, type DropLine } from '../drop-line'
import { rebaseActionItems, runAfterItem } from '../rebase-action-items'
import { ACTION_TEXT } from '../rebase-list-text'
import { ButtonMenu } from './ButtonMenu'
import { ContextMenu } from './ContextMenu'
import { RefLabels } from './RefLabels'

interface RebaseRowProps {
    row: RebaseListRow
    // null for a merge and for the stopped commit.
    action: RebaseAction | null
    // The commit a rebase is stopped at, which can't be moved or changed.
    isStopped: boolean
    summary: string
    // The commit a squash or fixup row goes into, and whether it is above or below in the list.
    into: { commitHash: string; arrow: '↑' | '↓' } | null
    isSelected: boolean
    // Being dragged.
    isMoving: boolean
    // Where the line marking the drop place goes, or null.
    dropLine: DropLine
    // Two lines, for a narrow list.
    isCompact: boolean
    isLocked: boolean
    top: number
    height: number
    // Said at the right end of the row, such as "Already on main", or null.
    note: string | null
    branchMenu: BranchMenu
    // Where focus goes when one of the row's menus closes.
    menuFinalFocus(): HTMLElement | boolean
    onClick(event: MouseEvent): void
    onChooseAction(action: RebaseAction): void
    // Opens the dialog for a command that runs after this commit, when commands can be added.
    onRunAfter?(): void
}

export function RebaseRow({
    row,
    action,
    isStopped,
    summary,
    into,
    isSelected,
    isMoving,
    dropLine,
    isCompact,
    isLocked,
    top,
    height,
    note,
    branchMenu,
    menuFinalFocus,
    onClick,
    onChooseAction,
    onRunAfter
}: RebaseRowProps): React.JSX.Element {
    const isFixed = row.isMerge || isStopped
    const { ref, handleRef } = useDraggable({
        id: row.hash,
        disabled: isFixed || isLocked,
        sensors: [PointerSensor],
        plugins: [Feedback.configure({ feedback: 'none' })]
    })
    const shortHash = shortHashOf(row.hash)
    const actionItems = isFixed || isLocked ? [] : rebaseActionItems(onChooseAction)
    const items =
        onRunAfter === undefined || isLocked ? actionItems : [...actionItems, runAfterItem(onRunAfter)]
    const isStruck = action === 'drop' || row.leftOut !== null
    const summaryClass = isStruck ? 'text-ink-3 line-through' : isFixed ? 'text-ink-3' : undefined
    // Compact rows stack two lines, which keep their full line height.
    const textClass = isCompact ? 'truncate' : 'centered-label'
    // In the narrowest list the row's own hash makes room for "into …".
    const hashClass = `${textClass} flex-none font-mono text-code text-ink-3 ${isCompact && (into || note) ? '@max-[10rem]:hidden' : ''}`
    const hashText = <span className={hashClass}>{shortHash}</span>
    const noteText = note !== null && (
        <span
            className={`${textClass} text-small text-ink-3 ${isCompact ? 'min-w-0' : 'max-w-2/5 flex-none'}`}
        >
            {note}
        </span>
    )
    const labels = <RefLabels commit={row} branchMenu={branchMenu} lineColor={null} />
    const summaryText = <span className={`${textClass} min-w-0 flex-1 ${summaryClass ?? ''}`}>{summary}</span>
    const intoText = into && (
        <span className={`${textClass} flex-none text-small text-ink-3`}>
            into <span className="font-mono">{shortHashOf(into.commitHash)}</span> {into.arrow}
        </span>
    )

    return (
        <ContextMenu items={items} finalFocus={menuFinalFocus}>
            <li
                // The draggable marks a disabled element as disabled for screen readers, and a fixed row can be selected.
                ref={isFixed ? undefined : ref}
                className={`list-row absolute inset-x-0 gap-1 overflow-hidden pr-0 pl-1 ${isMoving ? 'opacity-45' : ''} ${
                    dropLine === null ? '' : DROP_LINE_CLASS[dropLine]
                }`}
                style={{ top, height }}
                data-selected={isSelected}
                data-rebase-hash={row.hash}
            >
                {action === null ? (
                    // As wide as the handle and the action button together.
                    <span className="flex w-27 flex-none pl-0.5">
                        {isStopped ? (
                            <Pause className="size-4 text-ink-3" aria-hidden="true" />
                        ) : (
                            <GitMerge className="size-4 text-ink-3" aria-label="Merge commit" />
                        )}
                    </span>
                ) : (
                    <>
                        <button
                            ref={handleRef}
                            className="flex w-5 flex-none cursor-grab touch-none justify-center self-stretch text-ink-3"
                            type="button"
                            tabIndex={-1}
                            aria-label={`Move ${shortHash}`}
                        >
                            <GripVertical className="size-4 self-center" aria-hidden="true" />
                        </button>
                        <ButtonMenu
                            items={items}
                            buttonClassName={`button button-quiet w-21 flex-none justify-between gap-1 px-1.5 ${
                                action === 'pick' ? 'font-normal text-ink-3' : 'font-bold'
                            }`}
                            buttonLabel={`${ACTION_TEXT[action].label} ${shortHash}`}
                            disabled={isLocked}
                            side="bottom"
                            align="start"
                            finalFocus={menuFinalFocus}
                        >
                            <span className="centered-label">{ACTION_TEXT[action].label}</span>
                            <ChevronDown className="size-3 flex-none" aria-hidden="true" />
                        </ButtonMenu>
                    </>
                )}
                <button
                    className="list-row-select self-stretch py-0 pr-3 pl-1 whitespace-nowrap"
                    type="button"
                    aria-current={isSelected}
                    data-rebase-row={row.hash}
                    onClick={onClick}
                >
                    {isCompact ? (
                        // The labels go under the summary, so a long branch name can't push the summary out.
                        <span className="@container flex min-w-0 flex-1 flex-col">
                            <span className="flex min-w-0">{summaryText}</span>
                            <span className="flex min-w-0 items-center gap-2 overflow-hidden">
                                {hashText}
                                {intoText}
                                {noteText}
                                {labels}
                            </span>
                        </span>
                    ) : (
                        <>
                            {hashText}
                            {labels}
                            {summaryText}
                            {intoText}
                            {noteText}
                        </>
                    )}
                </button>
            </li>
        </ContextMenu>
    )
}
