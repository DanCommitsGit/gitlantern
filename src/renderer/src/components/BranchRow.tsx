import type { ReactNode } from 'react'
import type { Branch } from '../../../shared/repository-types'
import { switchPreview } from '../branch-previews'
import { GLOSSARY, type GlossaryEntry } from '../glossary'
import { CommandButton } from './CommandButton'
import { Hint } from './Hint'
import { RowMenu, type RowMenuItem } from './RowMenu'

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
        <Hint entry={entry}>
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

export function HeadLabel(): React.JSX.Element {
    return (
        <Hint entry={GLOSSARY.head}>
            <span className="ref-label" data-kind="head">
                HEAD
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
            className={`group flex min-h-7 items-center gap-2 py-0.5 pr-3 whitespace-nowrap ${isIndented ? 'pl-8.5' : 'pl-3'}`}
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
    menuItems,
    onSwitch
}: {
    branch: Branch
    label: string
    isCurrent: boolean
    isIndented?: boolean
    isSwitching: boolean
    // The row's right-click menu; none when empty.
    menuItems: RowMenuItem[]
    onSwitch(): void
}): React.JSX.Element {
    const row = (
        <SidebarRow isIndented={isIndented}>
            {isCurrent && <HeadLabel />}
            <span className="min-w-0 truncate">{label}</span>
            {!isCurrent && (
                // Hidden until the row is hovered or the button has keyboard focus, so Tab still reaches it.
                <CommandButton
                    className="button button-quiet min-h-6 flex-none px-1.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    preview={switchPreview({ name: branch.name, isRemote: false })}
                    disabled={isSwitching}
                    aria-label={`Switch to ${branch.name}`}
                    onClick={onSwitch}
                >
                    Switch
                </CommandButton>
            )}
            <span className="flex-1" />
            {branch.ahead > 0 && <TrackCount entry={GLOSSARY.ahead} arrow="↑" count={branch.ahead} />}
            {branch.behind > 0 && <TrackCount entry={GLOSSARY.behind} arrow="↓" count={branch.behind} />}
        </SidebarRow>
    )
    return menuItems.length === 0 ? (
        row
    ) : (
        <RowMenu items={menuItems}>
            <div>{row}</div>
        </RowMenu>
    )
}
