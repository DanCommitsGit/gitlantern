import { useState } from 'react'

// Whether a search box has focus, with the handlers that track it.
export function useSearchFocus(): {
    isSearchFocused: boolean
    focusHandlers: { onFocus(): void; onBlur(): void }
} {
    const [isSearchFocused, setSearchFocused] = useState(false)
    return {
        isSearchFocused,
        focusHandlers: { onFocus: () => setSearchFocused(true), onBlur: () => setSearchFocused(false) }
    }
}
