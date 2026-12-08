import { Menu } from '@base-ui/react/menu'
import { Check, ChevronDown } from 'lucide-react'
import type { CommandPreview } from '../command-preview'
import { CommandControl } from './CommandControl'

export interface DiffOption {
    label: string
    checked: boolean
    preview: CommandPreview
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
                {options.map((option) => (
                    <CommandControl
                        key={option.label}
                        preview={option.preview}
                        render={
                            <label className="flex flex-none items-center gap-2 whitespace-nowrap text-ink-2">
                                <input
                                    type="checkbox"
                                    checked={option.checked}
                                    onChange={(event) => option.onChange(event.target.checked)}
                                />
                                {option.label}
                            </label>
                        }
                    />
                ))}
            </>
        )
    }

    return (
        <Menu.Root>
            <Menu.Trigger className="button min-h-6.5 flex-none gap-1 px-2">
                Options
                <ChevronDown className="size-4 text-ink-3" />
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Positioner side="bottom" align="end" sideOffset={4}>
                    <Menu.Popup className="popover-card w-auto min-w-40 gap-0 p-1">
                        {options.map((option) => (
                            <CommandControl
                                key={option.label}
                                preview={option.preview}
                                render={
                                    <Menu.CheckboxItem
                                        className="menu-item"
                                        checked={option.checked}
                                        onCheckedChange={option.onChange}
                                    >
                                        <span className="flex size-4 flex-none items-center">
                                            <Menu.CheckboxItemIndicator>
                                                <Check className="size-4" />
                                            </Menu.CheckboxItemIndicator>
                                        </span>
                                        {option.label}
                                    </Menu.CheckboxItem>
                                }
                            />
                        ))}
                    </Menu.Popup>
                </Menu.Positioner>
            </Menu.Portal>
        </Menu.Root>
    )
}
