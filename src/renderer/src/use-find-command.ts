import { useRef, type RefObject } from 'react'
import { useMenuCommand } from './use-menu-command'

/**
 * Makes Find go to the search box in the returned ref. Pass true as `isOnScreen` while the box is visible, for one
 * box at a time.
 */
export function useFindCommand(isOnScreen: boolean): RefObject<HTMLInputElement | null> {
    const searchRef = useRef<HTMLInputElement>(null)
    useMenuCommand(
        'find',
        isOnScreen
            ? () => {
                  searchRef.current?.focus()
                  searchRef.current?.select()
              }
            : null
    )
    return searchRef
}
