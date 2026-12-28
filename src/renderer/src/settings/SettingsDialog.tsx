import { Dialog } from '@base-ui/react/dialog'
import { Settings2 } from 'lucide-react'
import { useState } from 'react'
import { countOf } from '../../../shared/count-text'
import { ShortcutTooltip } from '../components/ShortcutTooltip'
import { UpdateButton } from '../components/UpdateButton'
import { useUpdateStatus } from '../updates/use-update-status'
import { useMenuCommand } from '../use-menu-command'
import { GitSettingsRow } from './GitSettingsRow'
import { OpenSourceNoticesButton } from './OpenSourceNotices'
import { searchSettings } from './search-settings'
import { useSettings } from './settings-context'
import { SETTINGS_GROUPS, SETTINGS_SECTIONS, type SettingsRowKey } from './settings-sections'
import { SettingRow } from './SettingRow'
import { SettingsFrame } from './SettingsFrame'
import { useShowSettingListener } from './show-setting'
import { SidebarButton } from './SidebarButton'
import { SidebarHeading } from './SidebarHeading'
import { UpdatesPanel } from './UpdatesPanel'

const GENERAL_SECTION_ID = 'general'
const GIT_SECTION_ID = 'git'

interface SettingsDialogProps {
    /** Closes Settings and opens the Git settings dialog. */
    onOpenGitSettings(): void
}

export function SettingsDialog({ onOpenGitSettings }: SettingsDialogProps): React.JSX.Element {
    const [query, setQuery] = useState('')
    const [open, setOpen] = useState(false)
    const [currentId, setCurrentId] = useState(GENERAL_SECTION_ID)
    const { saveFailed } = useSettings()
    const updateStatus = useUpdateStatus()
    // What a newly shown page starts scrolled to.
    const [startAt, setStartAt] = useState<SettingsRowKey | 'updates' | null>(null)
    const hiddenKeys: SettingsRowKey[] = [
        ...(updateStatus?.canInstall === true ? [] : (['autoUpdate'] as const)),
        // macOS always shows a popup.
        ...(window.api.platform === 'darwin' ? (['pushSuccessAlert'] as const) : [])
    ]
    const isSearching = query.trim() !== ''
    const { matches, matchMode } = searchSettings(query, hiddenKeys)
    const section = SETTINGS_SECTIONS.find((candidate) => candidate.id === currentId) ?? SETTINGS_SECTIONS[0]

    useMenuCommand('settings', () => setOpen(true))
    useMenuCommand('checkForUpdates', () => {
        showAt('updates')
        void window.api.checkForUpdates()
    })

    function chooseSection(id: string): void {
        setStartAt(null)
        setQuery('')
        setCurrentId(id)
    }

    function showAt(target: SettingsRowKey | 'updates'): void {
        const shownSection = SETTINGS_SECTIONS.find(
            (candidate) => target !== 'updates' && candidate.settings.includes(target)
        )
        // The updates panel is at the end of General.
        chooseSection(shownSection?.id ?? GENERAL_SECTION_ID)
        setStartAt(target)
        setOpen(true)
    }

    useShowSettingListener(showAt)

    // The browser keeps `startAt` in view while rows above load, until the person scrolls.
    function startClassOf(target: SettingsRowKey | 'updates'): string | undefined {
        return startAt === target ? '[scroll-initial-target:nearest]' : undefined
    }

    return (
        <Dialog.Root
            open={open}
            onOpenChange={(isOpen) => {
                if (!isOpen) setStartAt(null)
                setOpen(isOpen)
            }}
        >
            <UpdateButton onShowUpdates={() => showAt('updates')} />
            <ShortcutTooltip command="settings">
                <Dialog.Trigger className="button button-quiet button-icon" aria-label="Settings">
                    <Settings2 className="size-4 flex-none" />
                </Dialog.Trigger>
            </ShortcutTooltip>
            <SettingsFrame
                title="Settings"
                navigationLabel="Settings sections"
                searchLabel="Search settings"
                query={query}
                onQueryChange={(value) => {
                    setStartAt(null)
                    setQuery(value)
                }}
                matchMode={matchMode}
                navigation={SETTINGS_GROUPS.map((group) => (
                    <div key={group} className="flex flex-col gap-0.5">
                        <SidebarHeading name={group} />
                        {SETTINGS_SECTIONS.filter((candidate) => candidate.group === group).map(
                            ({ id, name, icon }) => {
                                const matchCount = matches.filter((match) => match.section.id === id).length
                                return (
                                    <SidebarButton
                                        key={id}
                                        name={name}
                                        icon={icon}
                                        count={isSearching && matchCount > 0 ? matchCount : undefined}
                                        isCurrent={!isSearching && id === section.id}
                                        isUnmatched={isSearching && matchCount === 0}
                                        onClick={() => chooseSection(id)}
                                    />
                                )
                            }
                        )}
                    </div>
                ))}
                navigationFooter={
                    <div className="flex flex-col items-start border-t border-line px-2 pt-2">
                        {updateStatus !== null && (
                            <span className="text-small text-ink-2">
                                GitLantern {updateStatus.currentVersion}
                            </span>
                        )}
                        <OpenSourceNoticesButton className="cursor-pointer text-small text-ink-3 underline-offset-2 hover:text-ink hover:underline" />
                    </div>
                }
                pageTitle={isSearching ? countOf(matches.length, 'setting') : section.name}
                closeLabel="Close settings"
                banner={
                    saveFailed && (
                        <div
                            className="banner banner-danger mx-6 mt-2 flex flex-none items-center gap-2"
                            role="alert"
                        >
                            <span className="min-w-0 flex-1">
                                Couldn&apos;t save that setting. Try again.
                            </span>
                            <button
                                className="button"
                                type="button"
                                onClick={() => void window.api.showLogs()}
                            >
                                Open logs
                            </button>
                        </div>
                    )
                }
                pageKey={isSearching ? 'search' : section.id}
            >
                {isSearching ? (
                    <>
                        {matches.map(({ section: matchSection, settingKey }) => (
                            <SettingRow
                                key={settingKey}
                                settingKey={settingKey}
                                sectionName={matchSection.name}
                            />
                        ))}
                        {matches.length === 0 && <p className="py-3.5 text-ink-2">No matching settings</p>}
                    </>
                ) : (
                    <>
                        {section.settings
                            .filter((settingKey) => !hiddenKeys.includes(settingKey))
                            .map((settingKey) => (
                                <div key={settingKey} className={startClassOf(settingKey)}>
                                    <SettingRow settingKey={settingKey} />
                                </div>
                            ))}
                        {section.id === GIT_SECTION_ID && (
                            <GitSettingsRow
                                onOpen={() => {
                                    setOpen(false)
                                    onOpenGitSettings()
                                }}
                            />
                        )}
                        {section.id === GENERAL_SECTION_ID && (
                            <div className={startClassOf('updates')}>
                                <UpdatesPanel />
                            </div>
                        )}
                    </>
                )}
            </SettingsFrame>
        </Dialog.Root>
    )
}
