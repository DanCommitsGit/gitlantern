// macOS writes modifiers as symbols in this order, with no separators: ⌃⌥⇧⌘.
const MAC_MODIFIERS: Record<string, { symbol: string; order: number }> = {
    Control: { symbol: '⌃', order: 0 },
    Alt: { symbol: '⌥', order: 1 },
    Shift: { symbol: '⇧', order: 2 },
    Command: { symbol: '⌘', order: 3 },
    CommandOrControl: { symbol: '⌘', order: 3 }
}

const OTHER_MODIFIERS: Record<string, string> = { CommandOrControl: 'Ctrl', Control: 'Ctrl' }

/** An Electron accelerator such as `CommandOrControl+Shift+F`, written the way `platform` shows shortcuts. */
export function shortcutText(accelerator: string, platform: string): string {
    const parts = accelerator.split('+')
    const key = parts.at(-1) ?? ''
    const modifiers = parts.slice(0, -1)
    if (platform !== 'darwin') {
        return [...modifiers.map((modifier) => OTHER_MODIFIERS[modifier] ?? modifier), key].join('+')
    }
    const symbols = modifiers
        .map((modifier) => MAC_MODIFIERS[modifier] ?? { symbol: modifier, order: -1 })
        .sort((first, second) => first.order - second.order)
        .map((modifier) => modifier.symbol)
    return symbols.join('') + (key === 'Plus' ? '+' : key)
}
