import { Dialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { DimWindowControls } from '../components/DimWindowControls'
import type { MatchMode } from '../../../shared/text-search'
import { SearchHighlight } from '../search/SearchHighlight'
import { useSearchFocus } from '../search/use-search-focus'

interface SettingsFrameProps {
    title: string
    navigationLabel: string
    searchLabel: string
    query: string
    onQueryChange(query: string): void
    /** How the search matched, to highlight the matches. */
    matchMode: MatchMode
    /** The sections, which scroll. */
    navigation: ReactNode
    /** Pinned under the sections. */
    navigationFooter?: ReactNode
    pageTitle: string
    closeLabel: string
    /** Pinned above the page, under its title. */
    banner?: ReactNode
    /** Pinned above the scrolling page, such as tabs. */
    pageHeader?: ReactNode
    /** Pinned under the scrolling page. */
    footer?: ReactNode
    /** When this changes, the page scrolls back to the top. */
    pageKey: string
    children: ReactNode
}

/** The popup that Settings and Git settings share: a sidebar with a search box and a page that scrolls. Goes inside a Dialog.Root. */
export function SettingsFrame({
    title,
    navigationLabel,
    searchLabel,
    query,
    onQueryChange,
    matchMode,
    navigation,
    navigationFooter,
    pageTitle,
    closeLabel,
    banner,
    pageHeader,
    footer,
    pageKey,
    children
}: SettingsFrameProps): React.JSX.Element {
    const { isSearchFocused, focusHandlers } = useSearchFocus()
    return (
        <Dialog.Portal>
            <DimWindowControls />
            <Dialog.Backdrop className="dialog-backdrop" />
            <Dialog.Popup className="dialog h-[min(600px,calc(100vh-96px))] w-[min(880px,calc(100vw-48px))] flex-row gap-0 overflow-hidden p-0">
                <SearchHighlight query={query} mode={matchMode} isSearchFocused={isSearchFocused}>
                    <nav
                        className="flex w-55 flex-none flex-col border-r border-line bg-sunken px-2 pt-4 pb-2"
                        aria-label={navigationLabel}
                    >
                        <Dialog.Title className="px-2 pb-3 text-head">{title}</Dialog.Title>
                        <input
                            className="input mb-1"
                            placeholder={searchLabel}
                            aria-label={searchLabel}
                            value={query}
                            onChange={(event) => onQueryChange(event.target.value)}
                            {...focusHandlers}
                        />
                        <div className="min-h-0 flex-1 overflow-auto">{navigation}</div>
                        {navigationFooter}
                    </nav>
                    <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex flex-none items-center gap-2 px-6 pt-4 pb-1">
                            <h3 className="min-w-0 flex-1 text-title">{pageTitle}</h3>
                            <Dialog.Close className="button button-quiet button-icon" aria-label={closeLabel}>
                                <X className="size-4 flex-none" />
                            </Dialog.Close>
                        </div>
                        {banner}
                        {pageHeader}
                        {/* A new page starts at the top. */}
                        <div key={pageKey} className="min-h-0 flex-1 overflow-auto px-6 pb-4">
                            {children}
                        </div>
                        {footer}
                    </div>
                </SearchHighlight>
            </Dialog.Popup>
        </Dialog.Portal>
    )
}
