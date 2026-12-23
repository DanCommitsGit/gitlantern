import { Feedback } from '@dnd-kit/dom'
import { PointerSensor, useDraggable } from '@dnd-kit/react'
import { ChevronDown, GitMerge, GripVertical } from 'lucide-react'
import type { MouseEvent } from 'react'
import type { RebaseAction, RebaseListRow } from '../../../shared/rebase-list'
import { shortHashOf } from '../../../shared/short-hash'
import type { BranchMenu } from '../branch-menu-items'
import { rebaseActionItems } from '../rebase-action-items'
import { ACTION_TEXT } from '../rebase-list-text'
import { ButtonMenu } from './ButtonMenu'
import { ContextMenu } from './ContextMenu'
import { RefLabels } from './RefLabels'

interface RebaseRowProps {
    row: RebaseListRow
    // null for a merge.
    action: RebaseAction | null
    summary: string
    // The commit a squash or fixup row goes into, and whether it is above or below in the list.
    into: { commitHash: string; arrow: '↑' | '↓' } | null
    isSelected: boolean
    // Being dragged.
    isMoving: boolean
    // Where the line marking the drop place goes, or null.
    dropLine: 'above' | 'below' | null
    // Two lines, for a narrow list.
    isCompact: boolean
    isLocked: boolean
    top: number
    height: number
    // Says that where the list is rebased onto has a copy of this commit, or null.
    alreadyThereText: string | null
    branchMenu: BranchMenu
    // Where focus goes when one of the row's menus closes.
    menuFinalFocus(): HTMLElement | boolean
    onClick(event: MouseEvent): void
    onChooseAction(action: RebaseAction): void
}

export function RebaseRow({
    row,
    action,
    summary,
    into,
    isSelected,
    isMoving,
    dropLine,
    isCompact,
    isLocked,
    top,
    height,
    alreadyThereText,
    branchMenu,
    menuFinalFocus,
    onClick,
    onChooseAction
}: RebaseRowProps): React.JSX.Element {
    const { ref, handleRef } = useDraggable({
        id: row.hash,
        disabled: row.isMerge || isLocked,
        sensors: [PointerSensor],
        plugins: [Feedback.configure({ feedback: 'none' })]
    })
    const shortHash = shortHashOf(row.hash)
    const items = row.isMerge || isLocked ? [] : rebaseActionItems(onChooseAction)
    const isStruck = action === 'drop' || row.leftOut !== null
    const summaryClass = isStruck ? 'text-ink-3 line-through' : row.isMerge ? 'text-ink-3' : undefined
    // In the narrowest list the row's own hash makes room for "into …".
    const hashClass = `flex-none font-mono text-code text-ink-3 ${isCompact && (into || alreadyThereText) ? '@max-[10rem]:hidden' : ''}`
    const hashText = <span className={hashClass}>{shortHash}</span>
    const alreadyThere = alreadyThereText !== null && (
        <span className={`truncate text-small text-ink-3 ${isCompact ? 'min-w-0' : 'max-w-2/5 flex-none'}`}>
            {alreadyThereText}
        </span>
    )
    const labels = <RefLabels commit={row} branchMenu={branchMenu} lineColor={null} />
    const summaryText = <span className={`min-w-0 flex-1 truncate ${summaryClass ?? ''}`}>{summary}</span>
    const intoText = into && (
        <span className="flex-none text-small text-ink-3">
            into <span className="font-mono">{shortHashOf(into.commitHash)}</span> {into.arrow}
        </span>
    )

    return (
        <ContextMenu items={items} finalFocus={menuFinalFocus}>
            <li
                // The draggable marks a disabled element as disabled for screen readers, and a merge can be selected.
                ref={row.isMerge ? undefined : ref}
                className={`list-row absolute inset-x-0 gap-1 overflow-hidden pr-0 pl-1 ${isMoving ? 'opacity-45' : ''} ${
                    dropLine === 'above'
                        ? 'shadow-[inset_0_2px_0_var(--color-ink)]'
                        : dropLine === 'below'
                          ? 'shadow-[inset_0_-2px_0_var(--color-ink)]'
                          : ''
                }`}
                style={{ top, height }}
                data-selected={isSelected}
                data-rebase-hash={row.hash}
            >
                {action === null ? (
                    // As wide as the handle and the action button together.
                    <span className="flex w-27 flex-none pl-0.5">
                        <GitMerge className="size-4 text-ink-3" aria-label="Merge commit" />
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
                                {alreadyThere}
                                {labels}
                            </span>
                        </span>
                    ) : (
                        <>
                            {hashText}
                            {labels}
                            {summaryText}
                            {intoText}
                            {alreadyThere}
                        </>
                    )}
                </button>
            </li>
        </ContextMenu>
    )
}
