import { ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { EditorRecents, EditorRepository } from '../../../shared/editor-recents'
import type { PopupMenuItem } from '../popup-menu-item'
import { useSettings } from '../settings/settings-context'
import { ButtonMenu } from './ButtonMenu'

function repositoryItems(repositories: EditorRepository[], onOpen: (path: string) => void): PopupMenuItem[] {
    return repositories.map((repository) => ({
        label: repository.name,
        detail: repository.path,
        preview: null,
        onSelect: () => onOpen(repository.path)
    }))
}

interface EditorRecentsMenuProps {
    onOpen(path: string): void
}

/** "Open from another app", with the repositories recently opened in each other app. Hidden when there are none. */
export function EditorRecentsMenu({ onOpen }: EditorRecentsMenuProps): React.JSX.Element | null {
    const { settings } = useSettings()
    const [editors, setEditors] = useState<EditorRecents[]>([])

    useEffect(() => {
        let isCurrent = true
        window.api.editorRecents().then(
            (found) => isCurrent && setEditors(found.filter((editor) => editor.repositories.length > 0)),
            (error: unknown) => console.error('Could not read the other apps’ recent repositories', error)
        )
        return () => {
            isCurrent = false
        }
    }, [settings.editorRecents, settings.hiddenEditors])

    if (editors.length === 0) return null
    const items =
        editors.length === 1
            ? repositoryItems(editors[0].repositories, onOpen)
            : editors.map((editor) => ({
                  label: editor.name,
                  preview: null,
                  submenu: repositoryItems(editor.repositories, onOpen)
              }))
    return (
        <ButtonMenu
            buttonClassName="button button-quiet self-start"
            side="right"
            align="start"
            popupClassName="max-w-[min(30rem,var(--available-width))]"
            items={items}
        >
            <span className="centered-label">Open from another app</span>
            <ChevronRight className="size-4 text-ink-3" />
        </ButtonMenu>
    )
}
