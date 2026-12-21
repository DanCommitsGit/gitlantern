import { ChevronDown } from 'lucide-react'
import type { CommandPreview } from '../command-preview'
import { ButtonMenu } from './ButtonMenu'
import { CommandControl } from './CommandControl'

export interface DiffOption {
    label: string
    checked: boolean
    // The command the option adds or runs, or null when it runs none.
    preview: CommandPreview | null
    onChange(checked: boolean): void
}

interface DiffOptionsProps {
    options: DiffOption[]
    // Checkboxes in a row when true, an Options menu otherwise.
    isInline: boolean
}

export function DiffOptions({ options, isInline }: DiffOptionsProps): React.JSX.Element {
    if (isInline) {
        return (
            <>
                {options.map((option) => {
                    const checkbox = (
                        <label
                            key={option.label}
                            className="flex min-h-[1lh] flex-none items-center gap-2 whitespace-nowrap text-ink-2"
                        >
                            <input
                                type="checkbox"
                                checked={option.checked}
                                onChange={(event) => option.onChange(event.target.checked)}
                            />
                            <span className="centered-label">{option.label}</span>
                        </label>
                    )
                    return option.preview === null ? (
                        checkbox
                    ) : (
                        <CommandControl key={option.label} preview={option.preview} render={checkbox} />
                    )
                })}
            </>
        )
    }

    return (
        <ButtonMenu
            buttonClassName="button min-h-6.5 flex-none gap-1 px-2"
            side="bottom"
            align="end"
            items={options.map((option) => ({
                label: option.label,
                preview: option.preview,
                isChecked: option.checked,
                keepsMenuOpen: true,
                onSelect: () => option.onChange(!option.checked)
            }))}
        >
            <span className="centered-label">Options</span>
            <ChevronDown className="size-4 text-ink-3" />
        </ButtonMenu>
    )
}
