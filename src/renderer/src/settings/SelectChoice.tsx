import { Select } from '@base-ui/react/select'
import { Check, ChevronDown } from 'lucide-react'
import { HighlightedText } from '../search/SearchHighlight'
import { SETTING_TEXT, type ChoiceSettingKey } from './setting-text'
import { useSettings } from './settings-context'

interface SelectChoiceProps {
    settingKey: ChoiceSettingKey
    labelId: string
    /** Called with the picked value instead of saving it to the setting. */
    onChoose?: (value: string) => void
}

export function SelectChoice({ settingKey, labelId, onChoose }: SelectChoiceProps): React.JSX.Element {
    const { settings, saveSetting } = useSettings()
    const { choices } = SETTING_TEXT[settingKey]

    function choose(value: string | null): void {
        if (value === null) return
        if (onChoose === undefined) saveSetting(settingKey, value as never)
        else onChoose(value)
    }

    return (
        <Select.Root items={choices} value={settings[settingKey]} onValueChange={choose}>
            <Select.Trigger
                className="button max-w-80 flex-none justify-between font-normal"
                aria-labelledby={labelId}
            >
                <Select.Value className="min-w-0 truncate">
                    {(value: string) => (
                        <HighlightedText
                            text={choices.find((choice) => choice.value === value)?.label ?? value}
                        />
                    )}
                </Select.Value>
                <Select.Icon>
                    <ChevronDown className="size-4 flex-none text-ink-3" />
                </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
                <Select.Positioner sideOffset={4}>
                    <Select.Popup className="popover-card w-auto min-w-(--anchor-width) gap-0 p-1">
                        <Select.List className="max-h-(--available-height) overflow-y-auto">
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
                                    <Select.ItemText>{choice.label}</Select.ItemText>
                                </Select.Item>
                            ))}
                        </Select.List>
                    </Select.Popup>
                </Select.Positioner>
            </Select.Portal>
        </Select.Root>
    )
}
