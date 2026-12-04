import type { ReactNode, Ref } from 'react'
import { SettingsDialog } from '../settings/SettingsDialog'
import { AppName } from './AppName'
import { NotificationButton } from './NotificationButton'

interface TitleBarProps {
    children?: ReactNode
    // Shown on the right, before the notifications button.
    actions?: ReactNode
    ref?: Ref<HTMLElement>
}

export function TitleBar({ children, actions, ref }: TitleBarProps): React.JSX.Element {
    return (
        <header ref={ref} className="title-bar">
            <AppName />
            {children}
            <span className="min-w-0 flex-1" />
            {actions}
            <NotificationButton />
            <SettingsDialog />
        </header>
    )
}
