import { Dialog } from '@base-ui/react/dialog'
import { useEffect, useMemo, useRef, useState } from 'react'
import { countOf } from '../../../shared/count-text'
import type { ConfigFileScope } from '../../../shared/git-config'
import { normalizeConfigKey } from '../../../shared/git-config-keys'
import { SettingsFrame } from '../settings/SettingsFrame'
import { SidebarButton } from '../settings/SidebarButton'
import { SidebarHeading } from '../settings/SidebarHeading'
import { withCommonKeys } from './common-setting-rows'
import { CommonSettingsPage } from './CommonSettingsPage'
import { ConfigInstanceAdder } from './ConfigInstanceAdder'
import { ConfigKeyRow } from './ConfigKeyRow'
import { ConfigScopeTabs } from './ConfigScopeTabs'
import { DiscardChangesDialog } from './DiscardChangesDialog'
import { buildConfigSections, type ConfigItem } from './config-model'
import { searchableItems, searchConfigItems } from './config-search'
import { configRowId } from './config-text'
import { GitConfigActionsContext, type GitConfigActions } from './git-config-context'
import { pendingLines } from './pending-changes'
import { PendingChangesBar } from './PendingChangesBar'
import { useGitConfig, type RunCommand } from './use-git-config'

// Rendering every key a loose search finds would fill the page with fields.
const MAX_SHOWN_RESULTS = 100

interface GitSettingsDialogProps {
    /** Runs a git command in the open repository and refreshes the command history and status. Absent when no repository is open. */
    runCommand?: RunCommand
    /** A setting of the Common page to show, with focus on its control. Without it, focus is on the search box. */
    initialKey?: string
    onClose(): void
}

function ConfigItemView({ item }: { item: ConfigItem }): React.JSX.Element {
    return item.kind === 'key' ? (
        <ConfigKeyRow configKey={item.key} />
    ) : (
        <ConfigInstanceAdder documentedName={item.documentedName} effect={item.effect} />
    )
}

/** Every git config setting, in the system, global, local and worktree files, to read and change. */
export function GitSettingsDialog({
    runCommand,
    initialKey,
    onClose
}: GitSettingsDialogProps): React.JSX.Element {
    const [query, setQuery] = useState('')
    // Null shows the Common page.
    const [chosenSectionName, setChosenSectionName] = useState<string | null>(null)
    const [chosenScope, setChosenScope] = useState<ConfigFileScope | null>(null)
    // The row to scroll to once it is rendered, and whether its control takes focus.
    const rowToShow = useRef(
        initialKey === undefined ? null : { name: normalizeConfigKey(initialKey), takesFocus: true }
    )
    const [isConfirmingDiscard, setIsConfirmingDiscard] = useState(false)
    const config = useGitConfig(runCommand)
    const { snapshot, savedSnapshot, keys, pending } = config
    const lines = savedSnapshot === null ? [] : pendingLines(pending.changes, savedSnapshot)
    const documentedNames = useMemo(() => keys.map(({ name }) => name), [keys])

    const sections = useMemo(
        () =>
            snapshot === null ? [] : buildConfigSections(snapshot, withCommonKeys(keys, window.api.platform)),
        [snapshot, keys]
    )
    const searchable = useMemo(() => searchableItems(sections), [sections])
    const isSearching = query.trim() !== ''
    const { items: matches, matchMode } = useMemo(
        () => searchConfigItems(searchable, query),
        [searchable, query]
    )
    const matchCountOf = (sectionName: string): number =>
        matches.filter((item) => item.sectionName === sectionName).length

    const scopes: ConfigFileScope[] = [
        'system',
        'global',
        ...(snapshot?.hasRepository === true ? (['local'] as const) : []),
        ...(snapshot?.hasRepository === true && snapshot.isWorktreeConfigEnabled
            ? (['worktree'] as const)
            : [])
    ]
    const defaultScope = snapshot?.hasRepository === true ? 'local' : 'global'
    const scope = chosenScope !== null && scopes.includes(chosenScope) ? chosenScope : defaultScope
    const section = sections.find(({ name }) => name === chosenSectionName)
    const isReadOnly = scope === 'system' && snapshot !== null && snapshot.files.system === null

    // A row is rendered once the settings have been read and its tab is shown.
    const isLoaded = snapshot !== null
    useEffect(() => {
        if (!isLoaded || rowToShow.current === null) return
        const { name, takesFocus } = rowToShow.current
        rowToShow.current = null
        const row = document.getElementById(configRowId(name))
        row?.scrollIntoView({ block: 'center' })
        if (!takesFocus) return
        // The row's dropdown, or its first field. The key's name comes before both and can take focus too.
        const control =
            row?.querySelector<HTMLElement>('[role="combobox"]') ?? row?.querySelector<HTMLElement>('input')
        control?.focus({ preventScroll: true })
    }, [scope, isLoaded])

    const actions: GitConfigActions = {
        scope,
        isReadOnly,
        isPending: (name) =>
            scope === 'system' && pending.changes.some((change) => normalizeConfigKey(change.name) === name),
        needsAdministrator: config.needsAdministrator,
        write: (change) => config.write(scope, change),
        isChanged: (name) => config.isChanged(scope, name),
        revert: (name) => config.revert(scope, name),
        showSource: (sourceScope, name) => {
            rowToShow.current = { name, takesFocus: false }
            setChosenScope(sourceScope)
        }
    }

    function showItems(items: ConfigItem[]): React.JSX.Element[] {
        const shownItems = isReadOnly ? items.filter(({ kind }) => kind === 'key') : items
        return shownItems.map((item) => (
            <ConfigItemView
                key={item.kind === 'key' ? item.key.normalizedName : `add:${item.documentedName}`}
                item={item}
            />
        ))
    }

    let page: React.JSX.Element
    if (config.loadError !== null) {
        page = (
            <div className="banner banner-danger mt-2" role="alert">
                {config.loadError}
            </div>
        )
    } else if (snapshot === null) {
        page = <p className="py-3.5 text-ink-2">Reading settings…</p>
    } else if (isSearching) {
        page = (
            <>
                {showItems(matches.slice(0, MAX_SHOWN_RESULTS))}
                {matches.length === 0 && <p className="py-3.5 text-ink-2">No matching settings</p>}
                {matches.length > MAX_SHOWN_RESULTS && (
                    <p className="py-3.5 text-ink-2">Type more to narrow the {matches.length} matches.</p>
                )}
            </>
        )
    } else {
        page =
            section === undefined ? (
                <CommonSettingsPage snapshot={snapshot} sections={sections} />
            ) : (
                <>{showItems(section.items)}</>
            )
    }

    function close(): void {
        if (pending.isSaving) return
        if (lines.length > 0) setIsConfirmingDiscard(true)
        else onClose()
    }

    return (
        <Dialog.Root open onOpenChange={(open) => !open && close()}>
            <GitConfigActionsContext.Provider value={actions}>
                <SettingsFrame
                    title="Git settings"
                    navigationLabel="Git settings sections"
                    searchLabel="Search git settings"
                    query={query}
                    onQueryChange={setQuery}
                    matchMode={matchMode}
                    navigation={
                        <div className="flex flex-col gap-0.5 pt-2">
                            <SidebarButton
                                name="Common"
                                isCurrent={!isSearching && section === undefined}
                                isUnmatched={isSearching}
                                onClick={() => {
                                    setQuery('')
                                    setChosenSectionName(null)
                                }}
                            />
                            <SidebarHeading name="All settings" />
                            {sections.map(({ name, setCount }) => (
                                <SidebarButton
                                    key={name}
                                    name={name}
                                    count={
                                        isSearching ? matchCountOf(name) || undefined : setCount || undefined
                                    }
                                    isCurrent={!isSearching && name === section?.name}
                                    isUnmatched={isSearching && matchCountOf(name) === 0}
                                    onClick={() => {
                                        setQuery('')
                                        setChosenSectionName(name)
                                    }}
                                />
                            ))}
                        </div>
                    }
                    pageTitle={isSearching ? countOf(matches.length, 'setting') : (section?.name ?? 'Common')}
                    closeLabel="Close git settings"
                    pageHeader={
                        snapshot !== null && (
                            <ConfigScopeTabs
                                scopes={scopes}
                                current={scope}
                                file={snapshot.files[scope]}
                                isReadOnly={isReadOnly}
                                needsAdministrator={config.needsAdministrator({ kind: 'system' })}
                                onChoose={setChosenScope}
                            />
                        )
                    }
                    footer={
                        (lines.length > 0 || pending.message !== null) && (
                            <PendingChangesBar
                                lines={lines}
                                documentedNames={documentedNames}
                                isOnSystemTab={scope === 'system'}
                                isSaving={pending.isSaving}
                                message={pending.message}
                                onDiscard={pending.discard}
                                onSave={() => void config.savePending()}
                            />
                        )
                    }
                    pageKey={`${isSearching ? 'search' : (section?.name ?? '')}:${scope}`}
                >
                    {page}
                </SettingsFrame>
                {isConfirmingDiscard && (
                    <DiscardChangesDialog
                        changeCount={lines.length}
                        onDiscard={onClose}
                        onKeepEditing={() => setIsConfirmingDiscard(false)}
                    />
                )}
            </GitConfigActionsContext.Provider>
        </Dialog.Root>
    )
}
