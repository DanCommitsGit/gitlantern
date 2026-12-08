import type { ButtonHTMLAttributes } from 'react'
import type { MenuCommand } from '../../../shared/app-menus'
import type { CommandPreview } from '../command-preview'
import { CommandControl } from './CommandControl'

interface CommandButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    preview: CommandPreview
    menuCommand?: MenuCommand
}

export function CommandButton({
    preview,
    menuCommand,
    children,
    ...buttonProps
}: CommandButtonProps): React.JSX.Element {
    return (
        <CommandControl
            preview={preview}
            menuCommand={menuCommand}
            render={
                <button type="button" {...buttonProps}>
                    {children}
                </button>
            }
        />
    )
}
