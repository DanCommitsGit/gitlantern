import type { Stash } from '../../../shared/repository-types'
import { stashItems } from '../stash-menu-items'
import { popStashPreview } from '../stash-previews'
import { useNow } from '../use-now'
import { CommandButton } from './CommandButton'
import { RelativeTime } from './RelativeTime'
import { ContextMenu } from './ContextMenu'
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
    const menuItems = Object.values(
        stashItems(stash, { restages, isRunning, onApply, onPop, onCreateBranch, onDrop })
    )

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
