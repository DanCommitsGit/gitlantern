import { describe, expect, it } from 'vitest'
import { shortcutText } from './shortcut-text'

describe('shortcutText', () => {
    it('writes Ctrl and the other modifiers with plus signs on Windows and Linux', () => {
        expect(shortcutText('CommandOrControl+Shift+F', 'win32')).toBe('Ctrl+Shift+F')
        expect(shortcutText('Control+Y', 'linux')).toBe('Ctrl+Y')
        expect(shortcutText('Alt+F4', 'win32')).toBe('Alt+F4')
        expect(shortcutText('F11', 'win32')).toBe('F11')
    })

    it('writes macOS symbols in the order macOS uses', () => {
        expect(shortcutText('CommandOrControl+Shift+F', 'darwin')).toBe('⇧⌘F')
        expect(shortcutText('Shift+CommandOrControl+Z', 'darwin')).toBe('⇧⌘Z')
        expect(shortcutText('Control+Command+F', 'darwin')).toBe('⌃⌘F')
        expect(shortcutText('CommandOrControl+Plus', 'darwin')).toBe('⌘+')
    })
})
