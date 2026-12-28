import { useEffect, useState } from 'react'
import type { EditorChoices } from '../../shared/editor-choice'

/**
 * The editors that can open a repository, or null until they are read. `searchAgain` looks for editors installed or
 * removed since the last read.
 */
export function useEditorChoices(searchAgain = false): EditorChoices | null {
    const [choices, setChoices] = useState<EditorChoices | null>(null)

    useEffect(() => {
        let isCurrent = true
        window.api.readEditorChoices(searchAgain).then(
            (read) => isCurrent && setChoices(read),
            (error: unknown) => console.error('Could not find the editors', error)
        )
        const unsubscribe = window.api.onEditorChoices(setChoices)
        return () => {
            isCurrent = false
            unsubscribe()
        }
    }, [searchAgain])

    return choices
}
