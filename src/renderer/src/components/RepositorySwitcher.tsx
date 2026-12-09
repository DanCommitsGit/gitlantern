import { Autocomplete } from '@base-ui/react/autocomplete'
import { Popover } from '@base-ui/react/popover'
import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { initAction } from '../../../shared/git-actions'
import type { CommandRecord } from '../../../shared/command-record'
import type { OpenResult, RecentRepository, RecentRepositoryStatus } from '../../../shared/gitlantern-api'
import { fuzzyFilter } from '../../../shared/text-search'
import { previewAction } from '../command-preview'
import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'
import { recentRepositoryMenuItems } from '../recent-repository-menu'
import { SearchHighlight } from '../search/SearchHighlight'
import { useSearchFocus } from '../search/use-search-focus'
import type { SwitcherPlacement } from './BranchSwitcher'
import { CloneDialog } from './CloneDialog'
import { CommandControl } from './CommandControl'
import { EditorRecentsMenu } from './EditorRecentsMenu'
import { RecentRepositoryRow } from './RecentRepositoryRow'
import { RowMenu } from './RowMenu'

const INIT_PREVIEW = previewAction(initAction(), 'Makes a new repository in a folder you choose.')

function reportFailure(error: unknown): void {
    raiseNotification('error', errorMessage(error))
}

interface RepositorySwitcherProps {
    placement: SwitcherPlacement | null
    currentPath: string
    onClose(): void
    onOpen(folder: string): void
    onCreate(folder: string): void
    onCloned(result: OpenResult, record: CommandRecord): void
    onCloseRepository(): void
}

export function RepositorySwitcher({
    placement,
    currentPath,
    onClose,
    onOpen,
    onCreate,
    onCloned,
    onCloseRepository
}: RepositorySwitcherProps): React.JSX.Element {
    const isOpen = placement !== null
    const [query, setQuery] = useState('')
    const [recentRepositories, setRecentRepositories] = useState<RecentRepository[]>([])
    const [statuses, setStatuses] = useState<Record<string, RecentRepositoryStatus>>({})
    const [isCloneDialogOpen, setIsCloneDialogOpen] = useState(false)
    const [readCount, setReadCount] = useState(0)
    // When the list was read, which each row's "how long ago" counts from.
    const [readAt, setReadAt] = useState(0)
    const { isSearchFocused, focusHandlers } = useSearchFocus()
    // Memoized, because Autocomplete highlights the first item again whenever the `items` prop changes.
    const items = useMemo(
        () =>
            fuzzyFilter(
                recentRepositories.filter((repository) => repository.path !== currentPath),
                query,
                ['name']
            ),
        [recentRepositories, currentPath, query]
    )

    // Each status arrives on its own, so a slow repository doesn't hold up the rest of the list.
    useEffect(() => {
        if (!isOpen) return
        let isCurrent = true
        window.api.recentRepositories().then((repositories) => {
            if (!isCurrent) return
            setRecentRepositories(repositories)
            setReadAt(Date.now())
            for (const repository of repositories) {
                if (repository.path === currentPath) continue
                window.api.readRecentRepositoryStatus(repository.path).then(
                    (status) =>
                        isCurrent && setStatuses((previous) => ({ ...previous, [repository.path]: status })),
                    (error: unknown) => console.error('Could not read a recent repository', error)
                )
            }
        }, reportFailure)
        return () => {
            isCurrent = false
        }
    }, [isOpen, currentPath, readCount])

    function close(): void {
        setQuery('')
        setStatuses({})
        onClose()
    }

    function pick(repository: RecentRepository, event: MouseEvent): void {
        if (statuses[repository.path]?.kind === 'missing') return
        close()
        const inNewWindow = window.api.platform === 'darwin' ? event.metaKey : event.ctrlKey
        if (inNewWindow) window.api.openRepositoryInNewWindow(repository.path).catch(reportFailure)
        else onOpen(repository.path)
    }

    async function chooseFolderThen(onChosen: (folder: string) => void): Promise<void> {
        close()
        try {
            const folder = await window.api.chooseFolder()
            if (folder !== null) onChosen(folder)
        } catch (error) {
            reportFailure(error)
        }
    }

    return (
        <>
            <Popover.Root open={isOpen} onOpenChange={(open) => !open && close()}>
                <Popover.Portal>
                    <Popover.Positioner
                        anchor={placement?.anchor}
                        side="bottom"
                        align={placement?.align ?? 'start'}
                        sideOffset={6}
                    >
                        <Popover.Popup className="popover-card w-110 gap-1 p-1">
                            <Autocomplete.Root
                                inline
                                open
                                items={items}
                                filter={null}
                                value={query}
                                onValueChange={setQuery}
                                autoHighlight="always"
                            >
                                <label className="flex flex-col gap-1 px-2 pt-1.5">
                                    <span className="text-label text-ink-2">Open a recent repository</span>
                                    <Autocomplete.Input className="input" {...focusHandlers} />
                                </label>
                                <SearchHighlight query={query} mode="fuzzy" isSearchFocused={isSearchFocused}>
                                    <Autocomplete.List className="max-h-96 overflow-auto">
                                        {(repository: RecentRepository) => (
                                            <RowMenu
                                                key={repository.path}
                                                items={recentRepositoryMenuItems(
                                                    repository.path,
                                                    () => setReadCount((count) => count + 1),
                                                    reportFailure
                                                )}
                                            >
                                                <Autocomplete.Item
                                                    value={repository}
                                                    className="menu-item flex-col items-stretch gap-0.5"
                                                    onClick={(event) => pick(repository, event)}
                                                >
                                                    <RecentRepositoryRow
                                                        repository={repository}
                                                        status={statuses[repository.path]}
                                                        now={readAt}
                                                    />
                                                </Autocomplete.Item>
                                            </RowMenu>
                                        )}
                                    </Autocomplete.List>
                                </SearchHighlight>
                                {items.length === 0 && (
                                    <p className="px-2 py-3 text-center text-small text-ink-3">
                                        {query.trim() === ''
                                            ? 'No other recent repositories'
                                            : 'No matching repositories'}
                                    </p>
                                )}
                            </Autocomplete.Root>
                            <EditorRecentsMenu
                                onOpen={(path) => {
                                    close()
                                    onOpen(path)
                                }}
                            />
                            <div className="flex items-center gap-1 border-t border-line px-1 pt-1">
                                <button
                                    className="button button-quiet"
                                    type="button"
                                    onClick={() => void chooseFolderThen(onOpen)}
                                >
                                    Open…
                                </button>
                                <CommandControl
                                    preview={INIT_PREVIEW}
                                    render={
                                        <button
                                            className="button button-quiet"
                                            type="button"
                                            onClick={() => void chooseFolderThen(onCreate)}
                                        >
                                            Create…
                                        </button>
                                    }
                                />
                                <button
                                    className="button button-quiet"
                                    type="button"
                                    onClick={() => {
                                        close()
                                        setIsCloneDialogOpen(true)
                                    }}
                                >
                                    Clone…
                                </button>
                                <button
                                    className="button button-quiet ml-auto"
                                    type="button"
                                    onClick={() => {
                                        close()
                                        onCloseRepository()
                                    }}
                                >
                                    Close repository
                                </button>
                            </div>
                        </Popover.Popup>
                    </Popover.Positioner>
                </Popover.Portal>
            </Popover.Root>
            {isCloneDialogOpen && (
                <CloneDialog
                    onCloned={(result, record) => {
                        setIsCloneDialogOpen(false)
                        onCloned(result, record)
                    }}
                    onClose={() => setIsCloneDialogOpen(false)}
                />
            )}
        </>
    )
}
