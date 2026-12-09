import { useEffect, useState } from 'react'
import type { EditorRecents } from '../../../shared/editor-recents'
import { useSettings } from './settings-context'

/** A checkbox for each editor installed on this computer, shown while Repositories from other editors is on. */
export function EditorChoices({ labelId }: { labelId: string }): React.JSX.Element | null {
    const { settings, saveSetting } = useSettings()
    const [editors, setEditors] = useState<EditorRecents[] | null>(null)
    const isOn = settings.editorRecents

    useEffect(() => {
        if (!isOn) return
        let isCurrent = true
        window.api.editorRecents().then(
            (found) => isCurrent && setEditors(found),
            (error: unknown) => console.error('Could not find the other editors', error)
        )
        return () => {
            isCurrent = false
        }
    }, [isOn])

    if (!isOn || editors === null) return null
    if (editors.length === 0)
        return <p className="text-small text-ink-2">No supported editors found on this computer.</p>
    return (
        <div className="flex flex-col gap-1.5" role="group" aria-labelledby={labelId}>
            {editors.map((editor) => (
                <label key={editor.id} className="flex min-h-[1lh] items-center gap-2">
                    <input
                        type="checkbox"
                        checked={!settings.hiddenEditors.includes(editor.id)}
                        onChange={(event) =>
                            saveSetting(
                                'hiddenEditors',
                                event.target.checked
                                    ? settings.hiddenEditors.filter((id) => id !== editor.id)
                                    : [...settings.hiddenEditors, editor.id]
                            )
                        }
                    />
                    <span className="centered-label">{editor.name}</span>
                </label>
            ))}
        </div>
    )
}
