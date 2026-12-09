import { useEffect, useState } from 'react'
import { EDITOR_IDS, EDITORS, type EditorId } from '../../../shared/editor-recents'
import { useSettings } from './settings-context'

/**
 * A checkbox for each supported app, shown while Repositories from other apps is on. The apps found on this computer
 * come first, and the others are behind a button.
 */
export function EditorChoices({ labelId }: { labelId: string }): React.JSX.Element | null {
    const { settings, saveSetting } = useSettings()
    const [foundIds, setFoundIds] = useState<EditorId[] | null>(null)
    const [showsMissing, setShowsMissing] = useState(false)
    const isOn = settings.editorRecents

    useEffect(() => {
        if (!isOn) return
        let isCurrent = true
        window.api.editorRecents().then(
            (found) => isCurrent && setFoundIds(found.map((editor) => editor.id)),
            (error: unknown) => console.error('Could not find the other apps', error)
        )
        return () => {
            isCurrent = false
        }
    }, [isOn])

    if (!isOn || foundIds === null) return null
    const missingIds = EDITOR_IDS.filter((id) => !foundIds.includes(id))

    function choice(id: EditorId, isFound: boolean): React.JSX.Element {
        return (
            <label key={id} className="flex min-h-[1lh] items-center gap-2">
                <input
                    type="checkbox"
                    checked={!settings.hiddenEditors.includes(id)}
                    onChange={(event) =>
                        saveSetting(
                            'hiddenEditors',
                            event.target.checked
                                ? settings.hiddenEditors.filter((hiddenId) => hiddenId !== id)
                                : [...settings.hiddenEditors, id]
                        )
                    }
                />
                <span className="centered-label">{EDITORS[id]}</span>
                {!isFound && <span className="centered-label text-small text-ink-3">Not found</span>}
            </label>
        )
    }

    return (
        <div className="flex flex-col gap-1.5" role="group" aria-labelledby={labelId}>
            {foundIds.length === 0 && (
                <p className="text-small text-ink-2">No supported apps found on this computer.</p>
            )}
            {foundIds.map((id) => choice(id, true))}
            {showsMissing && missingIds.map((id) => choice(id, false))}
            {missingIds.length > 0 && (
                <button
                    type="button"
                    className="button button-quiet self-start"
                    aria-expanded={showsMissing}
                    onClick={() => setShowsMissing(!showsMissing)}
                >
                    <span className="centered-label">
                        {showsMissing ? 'Show fewer' : `Show ${missingIds.length} more`}
                    </span>
                </button>
            )}
        </div>
    )
}
