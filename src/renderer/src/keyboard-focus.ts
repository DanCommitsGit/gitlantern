/** Sets `data-keyboard-focus` on the root element, which the styles require before showing keyboard focus. */
export function showKeyboardFocus(): void {
    document.documentElement.dataset['keyboardFocus'] = ''
}

/** Shows keyboard focus from a press of Tab until the next mouse click. */
export function trackKeyboardFocus(): void {
    window.addEventListener(
        'keydown',
        (event) => {
            if (event.key === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey) showKeyboardFocus()
        },
        true
    )
    window.addEventListener(
        'pointerdown',
        () => delete document.documentElement.dataset['keyboardFocus'],
        true
    )
}
