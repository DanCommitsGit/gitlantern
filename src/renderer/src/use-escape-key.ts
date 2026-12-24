import { useEffect, useEffectEvent } from 'react'

// Escape in one of these is theirs.
const OWN_ESCAPE = '[role="menu"], [role="menubar"], [role="dialog"], [role="alertdialog"]'

/**
 * Calls `onEscape` for Escape pressed outside menus and dialogs. When `onEscape` returns true, nothing else receives the
 * key press. Pass null while it should do nothing.
 */
export function useEscapeKey(onEscape: (() => boolean) | null): void {
    const escape = useEffectEvent(() => onEscape?.() ?? false)
    const isListening = onEscape !== null
    useEffect(() => {
        if (!isListening) return
        function onKeyDown(event: KeyboardEvent): void {
            const target = event.target as Element
            // An open dialog owns Escape even before focus has moved into it.
            if (document.querySelector('[role="dialog"], [role="alertdialog"]') !== null) return
            if (event.key !== 'Escape' || target.closest(OWN_ESCAPE) !== null) return
            // A dialog that `onEscape` opens would otherwise receive this key press and close again.
            if (escape()) event.stopPropagation()
        }
        // In the capture phase, so a drag that this same key press cancels still counts as running.
        window.addEventListener('keydown', onKeyDown, true)
        return () => window.removeEventListener('keydown', onKeyDown, true)
    }, [isListening])
}
