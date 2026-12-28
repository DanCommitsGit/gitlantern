import type { ReactNode } from 'react'
import { branchSyncTextOf } from '../../../shared/branch-sync'
import type { Branch } from '../../../shared/repository-types'
import { switchPreview } from '../branch-previews'
import { GLOSSARY, type GlossaryEntry } from '../glossary'
import { CommandButton } from './CommandButton'
import { Hint } from './Hint'
import { ContextMenu } from './ContextMenu'
import { TextTooltip } from './TextTooltip'
import type { PopupMenuItem } from '../popup-menu-item'

function TrackCount({
    entry,
    arrow,
    count
}: {
    entry: GlossaryEntry
    arrow: string
    count: number
}): React.JSX.Element {
    return (
        <Hint entry={entry} isTabStop={false}>
            <span className="font-mono text-small text-ink-2">
                <span aria-hidden="true">
                    {arrow}
                    {count}
                </span>
                <span className="sr-only">
                    {count} {entry.term.toLowerCase()}
                </span>
            </span>
        </Hint>
    )
}

// The remotes a branch pulls from and pushes to when they differ, with the full detail on hover. It is cut short
// before the branch name is.
function SyncLabel({ branch }: { branch: Branch }): React.JSX.Element | null {
    const text = branchSyncTextOf(branch)
    if (text === null) return null

    return (
        <TextTooltip text={text.description}>
            <span className="flex min-h-[1lh] min-w-0 shrink-[1000] cursor-help items-center" tabIndex={-1}>
                <span className="centered-label text-small text-ink-2">
                    <span aria-hidden="true">{text.label}</span>
                    <span className="sr-only">{text.description}</span>
                </span>
            </span>
        </TextTooltip>
    )
}

export function HeadLabel({ isTabStop = true }: { isTabStop?: boolean }): React.JSX.Element {
    return (
        <Hint entry={GLOSSARY.head} isTabStop={isTabStop}>
            <span className="ref-label" data-kind="head">
                <span className="centered-label">HEAD</span>
            </span>
        </Hint>
    )
}

export function SidebarRow({
    isIndented = false,
    children
}: {
    isIndented?: boolean
    children: ReactNode
}): React.JSX.Element {
    return (
        <div
            className={`group flex min-h-7 items-center gap-2 py-0.5 pr-3 whitespace-nowrap ${isIndented ? 'pl-14' : 'pl-8.5'}`}
        >
            {children}
        </div>
    )
}

export function BranchRow({
    branch,
    label,
    isCurrent,
    isIndented,
    isSwitching,
    isTabStop,
    menuItems,
    onSwitch,
    onFocus
}: {
    branch: Branch
    label: string
    isCurrent: boolean
    isIndented?: boolean
    isSwitching: boolean
    // Whether Tab reaches this row.
    isTabStop: boolean
    menuItems: PopupMenuItem[]
    onSwitch(): void
    onFocus(): void
}): React.JSX.Element {
    return (
        <ContextMenu items={menuItems}>
            <div
                className="focus-visible:-outline-offset-2"
                tabIndex={isTabStop ? 0 : -1}
                data-branch-name={branch.name}
                onFocus={(event) => event.target === event.currentTarget && onFocus()}
            >
                <SidebarRow isIndented={isIndented}>
                    {isCurrent && <HeadLabel isTabStop={false} />}
                    <span className="centered-label">{label}</span>
                    {!isCurrent && (
                        // Shown while the row is hovered. Keyboard users switch with Enter on the row instead.
                        <CommandButton
                            className="button button-quiet min-h-6 flex-none px-1.5 opacity-0 group-hover:opacity-100"
                            preview={switchPreview({ name: branch.name, isRemote: false })}
                            disabled={isSwitching}
                            tabIndex={-1}
                            aria-label={`Switch to ${branch.name}`}
                            onClick={onSwitch}
                        >
                            Switch
                        </CommandButton>
                    )}
                    <span className="flex-1" />
                    <SyncLabel branch={branch} />
                    {branch.ahead > 0 && <TrackCount entry={GLOSSARY.ahead} arrow="↑" count={branch.ahead} />}
                    {branch.behind > 0 && (
                        <TrackCount entry={GLOSSARY.behind} arrow="↓" count={branch.behind} />
                    )}
                </SidebarRow>
            </div>
        </ContextMenu>
    )
}
