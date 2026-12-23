import type { ReactNode } from 'react'
import { GLOSSARY } from '../glossary'
import { REBASE_LIST_EXPLANATION } from '../rebase-list-text'
import { CommandControl } from './CommandControl'
import { Hint } from './Hint'
import { RunningLabel } from './RunningLabel'

interface RebaseListBarProps {
    // null when no branch is checked out.
    branchName: string | null
    typedCommand: string
    // Why the list can't start, shown on hover, or null.
    blockedReason: string | null
    isReady: boolean
    isRunning: boolean
    onStart(): void
    onCancel(): void
    // Where the list is rebased onto, and the options that go with it.
    children: ReactNode
}

export function RebaseListBar({
    branchName,
    typedCommand,
    blockedReason,
    isReady,
    isRunning,
    onStart,
    onCancel,
    children
}: RebaseListBarProps): React.JSX.Element {
    const isDisabled = !isReady || blockedReason !== null || isRunning
    return (
        <div className="flex flex-none flex-wrap items-center justify-end gap-2 border-b border-line p-3">
            <div className="flex min-w-0 flex-1 basis-48 flex-wrap items-center gap-x-3 gap-y-2">
                <h2 className="min-w-0 font-semibold wrap-anywhere">
                    <Hint entry={GLOSSARY.interactiveRebase}>
                        {branchName === null ? 'Interactive rebase' : `Interactive rebase of ${branchName}`}
                    </Hint>
                </h2>
                {children}
            </div>
            {/* Kept together, so a narrow list wraps the buttons as one. */}
            <div className="flex flex-none items-center gap-2">
                <button className="button flex-none" type="button" disabled={isRunning} onClick={onCancel}>
                    Cancel
                </button>
                <CommandControl
                    preview={{ typedCommand, explanation: REBASE_LIST_EXPLANATION }}
                    note={blockedReason ?? undefined}
                    render={
                        // aria-disabled rather than disabled, so hover and focus still show the reason.
                        <button
                            className="button button-primary flex-none data-running:cursor-progress data-running:opacity-100!"
                            type="button"
                            aria-disabled={isDisabled}
                            data-running={isRunning || undefined}
                            onClick={() => !isDisabled && onStart()}
                        >
                            {isRunning ? <RunningLabel label="Rebasing…" /> : 'Start rebase'}
                        </button>
                    }
                />
            </div>
        </div>
    )
}
