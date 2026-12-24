import { useEffect, useEffectEvent } from 'react'
import type { MenuCommand } from '../../../shared/app-menus'
import { Contributions } from './contributions'
import type { MenuDetails } from './menu-actions'
import type { SearchAction } from './search-action'

export type MenuDetailsEntry = [command: MenuCommand, details: MenuDetails]

export const searchActions = new Contributions<SearchAction>()
export const menuDetails = new Contributions<MenuDetailsEntry>()

// The items, or a function that builds them when the store is read. Null while there are none to offer yet.
type Offered<Item> = readonly Item[] | (() => readonly Item[]) | null

function useContribution<Item>(contributions: Contributions<Item>, items: Offered<Item>): void {
    const latestItems = useEffectEvent(() => (typeof items === 'function' ? items() : (items ?? [])))
    const isOffering = items !== null
    useEffect(
        () => (isOffering ? contributions.add(() => latestItems()) : undefined),
        [contributions, isOffering]
    )
}

/** Lists these rows in Search commands while the component is mounted. */
export function useSearchActions(actions: Offered<SearchAction>): void {
    useContribution(searchActions, actions)
}

/** Gives menu items in Search commands the previews and choices of their buttons. */
export function useMenuDetails(details: Offered<MenuDetailsEntry>): void {
    useContribution(menuDetails, details)
}
