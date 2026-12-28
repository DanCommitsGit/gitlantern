import { useRef, useState } from 'react'
import type { GitSettingRequest } from '../git-settings/git-setting-request'
import { GitSettingsDialog } from '../git-settings/GitSettingsDialog'
import type { RunCommand } from '../git-settings/use-git-config'
import { useSettings } from '../settings/settings-context'
import { SettingsDialog } from '../settings/SettingsDialog'
import { useMenuCheck, useMenuCommand } from '../use-menu-command'
import { AboutDialog } from './AboutDialog'
import { AppMenubar } from './AppMenubar'
import { AppName } from './AppName'
import { CommandSearch, type TypedCommandRepository } from './CommandSearch'
import { LogoMark } from './LogoMark'
import { NotificationButton } from './NotificationButton'

interface TitleBarProps {
    /** Runs a change to the open repository. Absent when no repository is open. */
    runCommand?: RunCommand
    gitSettingRequest?: GitSettingRequest
    /** Absent when no repository is open. */
    typedCommands?: TypedCommandRepository
}

export function TitleBar({ runCommand, gitSettingRequest, typedCommands }: TitleBarProps): React.JSX.Element {
    const titleBarRef = useRef<HTMLElement>(null)
    // Null while Git settings is closed. `key` is the setting it opened at, if any.
    const [gitSettings, setGitSettings] = useState<{ key?: string } | null>(null)
    const [handledRequest, setHandledRequest] = useState(gitSettingRequest)
    if (gitSettingRequest !== handledRequest) {
        setHandledRequest(gitSettingRequest)
        setGitSettings(gitSettingRequest ?? null)
    }
    useMenuCommand('gitSettings', runCommand === undefined ? null : () => setGitSettings({}))
    const { settings, saveSetting } = useSettings()
    // Only an open repository has a command bar.
    useMenuCommand(
        'commandBar',
        runCommand === undefined ? null : () => saveSetting('commandBar', !settings.commandBar)
    )
    useMenuCheck('commandBar', settings.commandBar)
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
            <CommandSearch anchor={titleBarRef} repository={typedCommands} />
            <NotificationButton />
            <SettingsDialog onOpenGitSettings={() => setGitSettings({})} />
            <AboutDialog />
            {gitSettings !== null && (
                <GitSettingsDialog
                    runCommand={runCommand}
                    initialKey={gitSettings.key}
                    onClose={() => setGitSettings(null)}
                />
            )}
        </header>
    )
}
