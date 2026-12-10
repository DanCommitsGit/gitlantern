import { useEffect, useRef, type RefObject } from 'react'
import { showKeyboardFocus } from './keyboard-focus'

function hasModifier(event: KeyboardEvent): boolean {
    return event.ctrlKey || event.shiftKey || event.metaKey || event.altKey
}

/**
 * Moves focus to the first menu name in `menubarRef` when Alt is pressed and released on its own, or F10 is pressed.
 * Either key again, or Escape with no menu open, puts focus back where it was.
 * Returns the element that had focus before the menus were opened by key or pointer.
 */
export function useMenuBarKeys(menubarRef: RefObject<HTMLElement | null>): RefObject<HTMLElement | null> {
    const focusBeforeMenus = useRef<HTMLElement | null>(null)

    useEffect(() => {
        // Alt only counts when it is released with nothing pressed or clicked since it went down.
        let isAltAlone = false

        function hasFocus(): boolean {
            return menubarRef.current?.contains(document.activeElement) ?? false
        }

        // Open menus are portaled outside the menubar, so they are matched by role.
        function rememberFocus(): void {
            const active = document.activeElement
            if (!(active instanceof HTMLElement) || hasFocus() || active.closest('[role="menu"]') !== null)
                return
            focusBeforeMenus.current = active
        }

        function toggleFocus(): void {
            showKeyboardFocus()
            if (hasFocus()) {
                focusBeforeMenus.current?.focus()
                return
            }
            rememberFocus()
            menubarRef.current?.querySelector<HTMLElement>('button')?.focus()
        }

        function onKeyDown(event: KeyboardEvent): void {
            isAltAlone = event.key === 'Alt' && !event.ctrlKey && !event.shiftKey && !event.metaKey
            if (event.key === 'F10' && !hasModifier(event)) {
                event.preventDefault()
                toggleFocus()
            } else if (event.key === 'Escape' && hasFocus()) {
                toggleFocus()
            }
        }

        function onKeyUp(event: KeyboardEvent): void {
            if (event.key === 'Alt' && isAltAlone) {
                event.preventDefault()
                toggleFocus()
            }
            isAltAlone = false
        }

        function onPointerDown(event: PointerEvent): void {
            isAltAlone = false
            if (event.target instanceof Node && menubarRef.current?.contains(event.target)) rememberFocus()
        }

        window.addEventListener('keydown', onKeyDown)
        window.addEventListener('keyup', onKeyUp)
        window.addEventListener('pointerdown', onPointerDown, true)
        return () => {
            window.removeEventListener('keydown', onKeyDown)
            window.removeEventListener('keyup', onKeyUp)
            window.removeEventListener('pointerdown', onPointerDown, true)
        }
    }, [menubarRef])

    return focusBeforeMenus
}
