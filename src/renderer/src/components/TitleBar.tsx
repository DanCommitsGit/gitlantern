import { SettingsDialog } from '../settings/SettingsDialog'
import { AppMenubar } from './AppMenubar'
import { AppName } from './AppName'
import { LogoMark } from './LogoMark'
import { NotificationButton } from './NotificationButton'

export function TitleBar(): React.JSX.Element {
    return (
        <header className="title-bar">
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
        </header>
    )
}
