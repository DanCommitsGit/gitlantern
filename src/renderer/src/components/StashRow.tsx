import { ArchiveRestore, ClipboardPaste, GitBranchPlus, Trash2 } from 'lucide-react'
import type { Stash } from '../../../shared/repository-types'
import {
    applyStashPreview,
    branchFromStashPreview,
    dropStashPreview,
    popStashPreview
} from '../stash-previews'
import { useNow } from '../use-now'
import { CommandButton } from './CommandButton'
import { RelativeTime } from './RelativeTime'
import { ContextMenu } from './ContextMenu'
import type { PopupMenuItem } from '../popup-menu-item'
import { useSettings } from '../settings/settings-context'

interface StashRowProps {
    stash: Stash
    // Under a heading with the branch name, so the second line leaves the branch out.
    isGrouped: boolean
    isRunning: boolean
    onShow(): void
    onApply(): void
    onPop(): void
    onCreateBranch(): void
    onDrop(): void
}

export function StashRow({
    stash,
    isGrouped,
    isRunning,
    onShow,
    onApply,
    onPop,
    onCreateBranch,
    onDrop
}: StashRowProps): React.JSX.Element {
    const now = useNow()
    // The commands shown have --index when the app will run them with it.
    const restages = useSettings().settings.restageStashedChanges || stash.gitRestages
    const age = <RelativeTime timestamp={Date.parse(stash.authorDate)} now={now} />
    const menuItems: PopupMenuItem[] = [
        {
            label: 'Apply',
            icon: ClipboardPaste,
            preview: applyStashPreview(stash.index, restages),
            disabled: isRunning,
            onSelect: onApply
        },
        {
            label: 'Pop',
            icon: ArchiveRestore,
            preview: popStashPreview(stash.index, restages),
            disabled: isRunning,
            onSelect: onPop
        },
        {
            label: 'Create branch from stash…',
            icon: GitBranchPlus,
            preview: branchFromStashPreview('<name>', stash.index),
            disabled: isRunning,
            onSelect: onCreateBranch
        },
        {
            label: 'Drop…',
            icon: Trash2,
            preview: dropStashPreview(stash.index),
            disabled: isRunning,
            onSelect: onDrop
        }
    ]

    return (
        <ContextMenu items={menuItems}>
            <div
                className={`group flex min-h-9 items-center gap-2 py-0.5 pr-3 ${isGrouped ? 'pl-14' : 'pl-8.5'}`}
            >
                <div className="flex min-w-0 flex-1 flex-col">
                    <button
                        className="min-w-0 cursor-pointer truncate text-left"
                        type="button"
                        onClick={onShow}
                    >
                        {stash.message}
                    </button>
                    <span className="truncate text-small text-ink-2">
                        {stash.branchName !== null && !isGrouped && <>{stash.branchName} · </>}
                        {age}
                    </span>
                </div>
                {/* Hidden until the row is hovered or the button has keyboard focus, so Tab still reaches it. */}
                <CommandButton
                    className="button button-quiet min-h-6 flex-none px-1.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    preview={popStashPreview(stash.index, restages)}
                    disabled={isRunning}
                    aria-label={`Pop ${stash.message}`}
                    onClick={onPop}
                >
                    Pop
                </CommandButton>
            </div>
        </ContextMenu>
    )
}
