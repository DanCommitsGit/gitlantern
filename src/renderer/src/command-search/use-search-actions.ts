import { useEffect, useEffectEvent } from 'react'
import type { MenuCommand } from '../../../shared/app-menus'
import type { CommandPreview } from '../command-preview'
import { Contributions } from './contributions'
import type { SearchAction } from './search-action'

export type MenuPreview = [command: MenuCommand, preview: CommandPreview]

export const searchActions = new Contributions<SearchAction>()
export const menuPreviews = new Contributions<MenuPreview>()

function useContribution<Item>(contributions: Contributions<Item>, items: readonly Item[]): void {
    const latestItems = useEffectEvent(() => items)
    useEffect(() => contributions.add(() => latestItems()), [contributions])
}

/** Lists these rows in Search commands while the component is mounted. */
export function useSearchActions(actions: readonly SearchAction[]): void {
    useContribution(searchActions, actions)
}

/** Gives menu items in Search commands the previews of their buttons. */
export function useMenuPreviews(previews: readonly MenuPreview[]): void {
    useContribution(menuPreviews, previews)
}
