import { Menu } from '@base-ui/react/menu'
import { ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { EditorRecents, EditorRepository } from '../../../shared/editor-recents'
import { useSettings } from '../settings/settings-context'

const POPUP_CLASS =
    'popover-card max-h-(--available-height) w-auto max-w-120 min-w-40 gap-0 overflow-y-auto p-1'

function RepositoryItems({
    repositories,
    onOpen
}: {
    repositories: EditorRepository[]
    onOpen(path: string): void
}): React.JSX.Element {
    return (
        <>
            {repositories.map((repository) => (
                <Menu.Item
                    key={repository.path}
                    className="menu-item flex-col items-stretch gap-0.5"
                    onClick={() => onOpen(repository.path)}
                >
                    <span className="truncate font-semibold">{repository.name}</span>
                    <span className="truncate font-mono text-small text-ink-3">{repository.path}</span>
                </Menu.Item>
            ))}
        </>
    )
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
    return (
        <Menu.Root>
            <Menu.Trigger className="button button-quiet self-start">
                <span className="centered-label">Open from another app</span>
                <ChevronRight className="size-4 text-ink-3" />
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Positioner side="right" align="start" sideOffset={4}>
                    <Menu.Popup className={POPUP_CLASS}>
                        {editors.length === 1 ? (
                            <RepositoryItems repositories={editors[0].repositories} onOpen={onOpen} />
                        ) : (
                            editors.map((editor) => (
                                <Menu.SubmenuRoot key={editor.id}>
                                    <Menu.SubmenuTrigger className="menu-item">
                                        <span className="centered-label flex-1">{editor.name}</span>
                                        <ChevronRight className="size-4 flex-none text-ink-3" />
                                    </Menu.SubmenuTrigger>
                                    <Menu.Portal>
                                        <Menu.Positioner>
                                            <Menu.Popup className={POPUP_CLASS}>
                                                <RepositoryItems
                                                    repositories={editor.repositories}
                                                    onOpen={onOpen}
                                                />
                                            </Menu.Popup>
                                        </Menu.Positioner>
                                    </Menu.Portal>
                                </Menu.SubmenuRoot>
                            ))
                        )}
                    </Menu.Popup>
                </Menu.Positioner>
            </Menu.Portal>
        </Menu.Root>
    )
}
