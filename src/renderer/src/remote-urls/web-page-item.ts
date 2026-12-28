import { ExternalLink } from 'lucide-react'
import type { PopupMenuItem } from '../popup-menu-item'
import type { RemoteWebPage } from './web-page'

export function webPageLabel(page: RemoteWebPage | null): string {
    return page === null ? 'View on the web' : `View on ${page.site}`
}

export function openWebPage(page: RemoteWebPage): void {
    // The main process opens http and https addresses in the default browser.
    window.open(page.address)
}

/** The menu item that opens a remote's web page, greyed out when the remote has none. */
export function webPageItem(page: RemoteWebPage | null): PopupMenuItem {
    return {
        label: webPageLabel(page),
        icon: ExternalLink,
        preview: null,
        disabled: page === null,
        onSelect: () => page && openWebPage(page)
    }
}
