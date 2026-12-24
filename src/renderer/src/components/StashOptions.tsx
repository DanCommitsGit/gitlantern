import { Popover } from '@base-ui/react/popover'
import { ChevronDown } from 'lucide-react'
import { PopoverPositioner } from './popup-positioners'

interface StashOptionsProps {
    keepStaged: boolean
    showIgnored: boolean
    onKeepStagedChange(keepStaged: boolean): void
    onShowIgnoredChange(showIgnored: boolean): void
}

export function StashOptions({
    keepStaged,
    showIgnored,
    onKeepStagedChange,
    onShowIgnoredChange
}: StashOptionsProps): React.JSX.Element {
    return (
        <Popover.Root>
            <Popover.Trigger className="button button-quiet px-1.5">
                <span className="centered-label">Options</span>
                <ChevronDown className="size-4" aria-hidden="true" />
            </Popover.Trigger>
            <Popover.Portal>
                <PopoverPositioner sideOffset={6} align="start">
                    <Popover.Popup className="popover-card">
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                className="accent-ink"
                                checked={keepStaged}
                                onChange={(event) => onKeepStagedChange(event.target.checked)}
                            />
                            Leave staged changes in place
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                className="accent-ink"
                                checked={showIgnored}
                                onChange={(event) => onShowIgnoredChange(event.target.checked)}
                            />
                            Show ignored files
                        </label>
                    </Popover.Popup>
                </PopoverPositioner>
            </Popover.Portal>
        </Popover.Root>
    )
}
