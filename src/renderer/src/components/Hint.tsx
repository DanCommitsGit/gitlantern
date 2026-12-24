import { Tooltip } from '@base-ui/react/tooltip'
import { useId, type ReactNode } from 'react'
import type { GlossaryEntry } from '../glossary'
import { useSettings } from '../settings/settings-context'
import { TooltipPositioner } from './popup-positioners'

export function Hint({
    entry,
    isTabStop = true,
    children
}: {
    entry: GlossaryEntry
    // False inside a row that takes focus itself, so Tab doesn't stop on each hint in a list.
    isTabStop?: boolean
    children: ReactNode
}): React.JSX.Element {
    const descriptionId = useId()
    const { settings } = useSettings()

    if (!settings.wordExplanations) return <>{children}</>

    return (
        <Tooltip.Root>
            <Tooltip.Trigger
                render={
                    <span
                        className="cursor-help"
                        tabIndex={isTabStop ? 0 : -1}
                        aria-describedby={descriptionId}
                    />
                }
            >
                {children}
            </Tooltip.Trigger>
            <span id={descriptionId} hidden>
                {entry.explanation}
            </span>
            <Tooltip.Portal>
                <TooltipPositioner sideOffset={6} align="start">
                    <Tooltip.Popup className="popover-card">
                        <strong>{entry.term}</strong>
                        <span className="text-ink-2">{entry.explanation}</span>
                        {entry.command && <span className="command">{entry.command}</span>}
                    </Tooltip.Popup>
                </TooltipPositioner>
            </Tooltip.Portal>
        </Tooltip.Root>
    )
}
