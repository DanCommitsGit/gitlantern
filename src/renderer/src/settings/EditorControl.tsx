import { CHOSEN_PROGRAM_ID, currentEditorOf } from '../../../shared/editor-choice'
import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'
import { useEditorChoices } from '../use-editor-choices'
import { Dropdown } from './Dropdown'
import { useSettings } from './settings-context'

// The dropdown's row that asks for a program. No editor has this id.
const CHOOSE_PROGRAM = 'choose-program'

export function EditorControl({ labelId }: { labelId: string }): React.JSX.Element | null {
    const { saveSetting } = useSettings()
    const choices = useEditorChoices(true)
    if (choices === null) return null

    function choose(value: string): void {
        if (value !== CHOOSE_PROGRAM) {
            saveSetting('editor', value)
            return
        }
        window.api.chooseEditorProgram().then(
            (isChosen) => isChosen && saveSetting('editor', CHOSEN_PROGRAM_ID),
            (error: unknown) => raiseNotification('error', errorMessage(error))
        )
    }

    return (
        <Dropdown
            choices={[
                ...choices.editors.map(({ id, name }) => ({ value: id, label: name })),
                { value: CHOOSE_PROGRAM, label: 'Choose a program…' }
            ]}
            value={currentEditorOf(choices)?.id ?? 'None found'}
            labelId={labelId}
            onChoose={choose}
        />
    )
}
