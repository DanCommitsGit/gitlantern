import type { ReactNode } from 'react'
import { CommandControl } from './CommandControl'
import { RunningLabel } from './RunningLabel'

interface RebaseListBarProps {
    title: ReactNode
    // The command and explanation of the primary button.
    typedCommand: string
    explanation: string
    actionLabel: string
    runningLabel: string
    // Why the primary button can't be used, shown on hover, or null.
    blockedReason: string | null
    isReady: boolean
    isRunning: boolean
    onAction(): void
    onCancel(): void
    // Buttons that go before Cancel.
    actions?: ReactNode
    // Options that go beside the title.
    children?: ReactNode
}

export function RebaseListBar({
    title,
    typedCommand,
    explanation,
    actionLabel,
    runningLabel,
    blockedReason,
    isReady,
    isRunning,
    onAction,
    onCancel,
    actions,
    children
}: RebaseListBarProps): React.JSX.Element {
    const isDisabled = !isReady || blockedReason !== null || isRunning
    return (
        <div className="flex flex-none flex-wrap items-center justify-end gap-2 border-b border-line p-3">
            <div className="flex min-w-0 flex-1 basis-48 flex-wrap items-center gap-x-3 gap-y-2">
                <h2 className="min-w-0 font-semibold wrap-anywhere">{title}</h2>
                {children}
            </div>
            {/* Kept together, so a narrow list wraps the buttons as one. */}
            <div className="flex flex-none items-center gap-2">
                {actions}
                <button className="button flex-none" type="button" disabled={isRunning} onClick={onCancel}>
                    Cancel
                </button>
                <CommandControl
                    preview={{ typedCommand, explanation }}
                    note={blockedReason ?? undefined}
                    render={
                        // aria-disabled rather than disabled, so hover and focus still show the reason.
                        <button
                            className="button button-primary flex-none data-running:cursor-progress data-running:opacity-100!"
                            type="button"
                            aria-disabled={isDisabled}
                            data-running={isRunning || undefined}
                            onClick={() => !isDisabled && onAction()}
                        >
                            {isRunning ? <RunningLabel label={runningLabel} /> : actionLabel}
                        </button>
                    }
                />
            </div>
        </div>
    )
}
