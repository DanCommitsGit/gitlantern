import { currentEditorOf } from '../../shared/editor-choice'
import { errorMessage } from './error-message'
import { raiseNotification } from './notifications/raise-notification'
import { showSetting } from './settings/show-setting'
import { useEditorChoices } from './use-editor-choices'
import { useMenuCommand, useMenuLabel } from './use-menu-command'

/**
 * The Repository menu's item that opens the repository in the editor. With no editor found, the item opens the Editor
 * setting.
 */
export function useEditorMenuCommand(): void {
    const choices = useEditorChoices()
    const editor = currentEditorOf(choices)

    function open(): void {
        if (editor === null) {
            showSetting('editor')
            return
        }
        window.api
            .openRepositoryInEditor()
            .catch((error: unknown) => raiseNotification('error', errorMessage(error)))
    }

    useMenuCommand('openInEditor', choices && open)
    useMenuLabel('openInEditor', editor && `Open in ${editor.name}`)
}
