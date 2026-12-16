import { Dialog } from '@base-ui/react/dialog'
import { Settings2, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { countOf } from '../../../shared/count-text'
import { DimWindowControls } from '../components/DimWindowControls'
import { ShortcutTooltip } from '../components/ShortcutTooltip'
import { UpdateButton } from '../components/UpdateButton'
import { HighlightedText, SearchHighlight } from '../search/SearchHighlight'
import { useSearchFocus } from '../search/use-search-focus'
import { useUpdateStatus } from '../updates/use-update-status'
import { useMenuCommand } from '../use-menu-command'
import { OpenSourceNoticesButton } from './OpenSourceNotices'
import { searchSettings } from './search-settings'
import { useSettings } from './settings-context'
import { SETTINGS_GROUPS, SETTINGS_SECTIONS, type SettingsRowKey } from './settings-sections'
import { SettingRow } from './SettingRow'
import { UpdatesPanel } from './UpdatesPanel'

const GENERAL_SECTION_ID = 'general'

export function SettingsDialog(): React.JSX.Element {
    const [query, setQuery] = useState('')
    const [open, setOpen] = useState(false)
    const [currentId, setCurrentId] = useState(GENERAL_SECTION_ID)
    const { isSearchFocused, focusHandlers } = useSearchFocus()
    const { saveFailed } = useSettings()
    const updateStatus = useUpdateStatus()
    const scrollToUpdates = useRef(false)
    const hiddenKeys: SettingsRowKey[] = [
        ...(updateStatus?.canInstall === true ? [] : (['autoUpdate'] as const)),
        // macOS always shows a popup.
        ...(window.api.platform === 'darwin' ? (['pushSuccessAlert'] as const) : [])
    ]
    const isSearching = query.trim() !== ''
    const matches = searchSettings(query, hiddenKeys)
    const section = SETTINGS_SECTIONS.find((candidate) => candidate.id === currentId) ?? SETTINGS_SECTIONS[0]

    useMenuCommand('settings', () => setOpen(true))

    function chooseSection(id: string): void {
        setQuery('')
        setCurrentId(id)
    }

    function showUpdates(): void {
        chooseSection(GENERAL_SECTION_ID)
        scrollToUpdates.current = true
        setOpen(true)
    }

    return (
        <Dialog.Root open={open} onOpenChange={setOpen}>
            <UpdateButton onShowUpdates={showUpdates} />
            <ShortcutTooltip command="settings">
                <Dialog.Trigger className="button button-quiet button-icon" aria-label="Settings">
                    <Settings2 className="size-4 flex-none" />
                </Dialog.Trigger>
            </ShortcutTooltip>
            <Dialog.Portal>
                <DimWindowControls />
                <Dialog.Backdrop className="dialog-backdrop" />
                <Dialog.Popup className="dialog h-[min(600px,calc(100vh-96px))] w-[min(880px,calc(100vw-48px))] flex-row gap-0 overflow-hidden p-0">
                    <SearchHighlight query={query} mode="fuzzy" isSearchFocused={isSearchFocused}>
                        <nav
                            className="flex w-55 flex-none flex-col border-r border-line bg-sunken px-2 pt-4 pb-2"
                            aria-label="Settings sections"
                        >
                            <Dialog.Title className="px-2 pb-3 text-head">Settings</Dialog.Title>
                            <input
                                className="input mb-1"
                                placeholder="Search settings"
                                aria-label="Search settings"
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                                {...focusHandlers}
                            />
                            <div className="min-h-0 flex-1 overflow-auto">
                                {SETTINGS_GROUPS.map((group) => (
                                    <div key={group} className="flex flex-col gap-0.5">
                                        <p className="px-2 pt-3 pb-1 text-label text-ink-3">{group}</p>
                                        {SETTINGS_SECTIONS.filter(
                                            (candidate) => candidate.group === group
                                        ).map(({ id, name, icon: Icon }) => {
                                            const matchCount = matches.filter(
                                                (match) => match.section.id === id
                                            ).length
                                            return (
                                                <button
                                                    key={id}
                                                    className="flex min-h-7.5 cursor-pointer items-center gap-2 rounded-md px-2 text-left font-medium text-ink-2 hover:bg-hover aria-[current=page]:bg-selected aria-[current=page]:font-semibold aria-[current=page]:text-ink data-[unmatched]:text-ink-3"
                                                    type="button"
                                                    aria-current={
                                                        !isSearching && id === section.id ? 'page' : undefined
                                                    }
                                                    data-unmatched={
                                                        isSearching && matchCount === 0 ? '' : undefined
                                                    }
                                                    onClick={() => chooseSection(id)}
                                                >
                                                    <Icon className="size-4 flex-none" aria-hidden="true" />
                                                    <span className="centered-label flex-1">
                                                        <HighlightedText text={name} />
                                                    </span>
                                                    {isSearching && matchCount > 0 && (
                                                        <span className="text-small text-ink-3">
                                                            {matchCount}
                                                        </span>
                                                    )}
                                                </button>
                                            )
                                        })}
                                    </div>
                                ))}
                            </div>
                            <div className="flex flex-col items-start border-t border-line px-2 pt-2">
                                {updateStatus !== null && (
                                    <span className="text-small text-ink-2">
                                        GitLantern {updateStatus.currentVersion}
                                    </span>
                                )}
                                <OpenSourceNoticesButton className="cursor-pointer text-small text-ink-3 underline-offset-2 hover:text-ink hover:underline" />
                            </div>
                        </nav>
                        <div className="flex min-w-0 flex-1 flex-col">
                            <div className="flex flex-none items-center gap-2 px-6 pt-4 pb-1">
                                <h3 className="min-w-0 flex-1 text-title">
                                    {isSearching ? countOf(matches.length, 'setting') : section.name}
                                </h3>
                                <Dialog.Close
                                    className="button button-quiet button-icon"
                                    aria-label="Close settings"
                                >
                                    <X className="size-4 flex-none" />
                                </Dialog.Close>
                            </div>
                            {saveFailed && (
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
                            )}
                            <div
                                // A new page starts at the top.
                                key={isSearching ? 'search' : section.id}
                                className="min-h-0 flex-1 overflow-auto px-6 pb-4"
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
                                        {matches.length === 0 && (
                                            <p className="py-3.5 text-ink-2">No matching settings</p>
                                        )}
                                    </>
                                ) : (
                                    <>
                                        {section.settings
                                            .filter((settingKey) => !hiddenKeys.includes(settingKey))
                                            .map((settingKey) => (
                                                <SettingRow key={settingKey} settingKey={settingKey} />
                                            ))}
                                        {section.id === GENERAL_SECTION_ID && (
                                            <div
                                                ref={(element) => {
                                                    if (element && scrollToUpdates.current) {
                                                        element.scrollIntoView()
                                                        scrollToUpdates.current = false
                                                    }
                                                }}
                                            >
                                                <UpdatesPanel />
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    </SearchHighlight>
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    )
}
