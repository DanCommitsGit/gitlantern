import { Select } from '@base-ui/react/select'
import { Check, ChevronDown } from 'lucide-react'
import { HighlightedText } from '../search/SearchHighlight'
import { SelectPositioner } from '../components/popup-positioners'

interface DropdownProps {
    choices: readonly { value: string; label: string }[]
    value: string
    labelId: string
    onChoose(value: string): void
    /** Added to the button's classes. */
    className?: string
}

/** A button that shows the current choice and opens the list of choices. */
export function Dropdown({
    choices,
    value,
    labelId,
    onChoose,
    className = ''
}: DropdownProps): React.JSX.Element {
    return (
        <Select.Root
            items={choices}
            value={value}
            onValueChange={(picked: string | null) => picked !== null && onChoose(picked)}
        >
            <Select.Trigger
                className={`button max-w-80 flex-none justify-between font-normal ${className}`}
                aria-labelledby={labelId}
            >
                <Select.Value className="centered-label">
                    {(current: string) => (
                        <HighlightedText
                            text={choices.find((choice) => choice.value === current)?.label ?? current}
                        />
                    )}
                </Select.Value>
                <Select.Icon>
                    <ChevronDown className="size-4 flex-none text-ink-3" />
                </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
                <SelectPositioner sideOffset={4} align="end">
                    <Select.Popup className="popover-card w-auto min-w-(--anchor-width) gap-0 p-1">
                        <Select.List className="min-h-0 overflow-y-auto">
                            {choices.map((choice) => (
                                <Select.Item
                                    key={choice.value}
                                    value={choice.value}
                                    className="menu-item pl-1.5"
                                >
                                    <span className="flex size-4 flex-none items-center">
                                        <Select.ItemIndicator>
                                            <Check className="size-4" />
                                        </Select.ItemIndicator>
                                    </span>
                                    <Select.ItemText className="centered-text wrap-anywhere">
                                        {choice.label}
                                    </Select.ItemText>
                                </Select.Item>
                            ))}
                        </Select.List>
                    </Select.Popup>
                </SelectPositioner>
            </Select.Portal>
        </Select.Root>
    )
}
