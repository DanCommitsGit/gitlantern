import { menuState } from '../use-menu-command'
import { orderActions } from './action-order'
import { menuActions } from './menu-actions'
import type { SearchAction } from './search-action'
import { menuDetails, searchActions } from './use-search-actions'

/** Every row Search commands has right now. */
export function readSearchActions(): SearchAction[] {
    const menuItems = menuActions({
        platform: window.api.platform,
        runnableCommands: menuState().runnable,
        labels: menuState().labels,
        details: new Map(menuDetails.read()),
        runMenuItem: (id) => void window.api.runMenuItem(id)
    })
    return orderActions(menuItems, searchActions.read())
}
