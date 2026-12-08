import { useRef } from 'react'
import { SettingsDialog } from '../settings/SettingsDialog'
import { AppMenubar } from './AppMenubar'
import { AppName } from './AppName'
import { CommandSearch } from './CommandSearch'
import { LogoMark } from './LogoMark'
import { NotificationButton } from './NotificationButton'

export function TitleBar(): React.JSX.Element {
    const titleBarRef = useRef<HTMLElement>(null)
    return (
        <header ref={titleBarRef} className="title-bar">
            {/* macOS shows the menus in its own menu bar. */}
            {window.api.platform === 'darwin' ? (
                <AppName />
            ) : (
                <>
                    <LogoMark />
                    <AppMenubar />
                </>
            )}
            <span className="min-w-0 flex-1" />
            <NotificationButton />
            <SettingsDialog />
            <CommandSearch anchor={titleBarRef} />
        </header>
    )
}
