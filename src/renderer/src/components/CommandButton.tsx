import type { ButtonHTMLAttributes } from 'react'
import type { MenuCommand } from '../../../shared/app-menus'
import type { CommandPreview } from '../command-preview'
import { CommandControl } from './CommandControl'

interface CommandButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    preview: CommandPreview
    menuCommand?: MenuCommand
    // Shown on hover beside the shortcut in place of the menu command's name.
    label?: string
    // Shown on hover even when the command card setting is off.
    note?: string
}

export function CommandButton({
    preview,
    menuCommand,
    label,
    note,
    children,
    ...buttonProps
}: CommandButtonProps): React.JSX.Element {
    return (
        <CommandControl
            preview={preview}
            menuCommand={menuCommand}
            label={label}
            note={note}
            render={
                <button type="button" {...buttonProps}>
                    {children}
                </button>
            }
        />
    )
}
