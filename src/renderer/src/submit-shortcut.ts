import type { KeyboardEvent } from 'react'

/** Ctrl+Enter, or Cmd+Enter, which submits a commit message. */
export function isSubmitShortcut(event: KeyboardEvent): boolean {
    return event.key === 'Enter' && (event.ctrlKey || event.metaKey)
}

/** Enter with no other key, outside of composing a character. */
export function isPlainEnter(event: KeyboardEvent): boolean {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return false
    return !(event.shiftKey || event.ctrlKey || event.metaKey || event.altKey)
}
