import { app, BrowserWindow, Menu } from 'electron'
import { textFieldMenuTemplate } from './text-field-menu-template'

export function addTextFieldMenus(): void {
    app.on('web-contents-created', (_event, contents) => {
        contents.on('context-menu', (_contextMenuEvent, params) => {
            const window = BrowserWindow.fromWebContents(contents)
            if (!params.isEditable || window === null) return
            const template = textFieldMenuTemplate(params, {
                replaceMisspelling: (suggestion) => contents.replaceMisspelling(suggestion),
                addToDictionary: (word) => contents.session.addWordToSpellCheckerDictionary(word),
                cut: () => contents.cut(),
                copy: () => contents.copy(),
                paste: () => contents.paste(),
                selectAll: () => contents.selectAll()
            })
            Menu.buildFromTemplate(template).popup({
                window,
                frame: params.frame ?? undefined,
                // Without a position the menu opens at the mouse, which can be far from the field.
                ...(params.menuSourceType === 'keyboard' ? { x: params.x, y: params.y } : {})
            })
        })
    })
}
