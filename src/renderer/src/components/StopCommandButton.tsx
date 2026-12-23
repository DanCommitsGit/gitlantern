import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'
import { CommandButton } from './CommandButton'

// What someone would press in a terminal.
const STOP_PREVIEW = { typedCommand: 'Ctrl+C', explanation: 'Ends the command, so the rebase stops there' }

export function StopCommandButton(): React.JSX.Element {
    return (
        <CommandButton
            className="button flex-none"
            preview={STOP_PREVIEW}
            onClick={() =>
                window.api
                    .stopCommand()
                    .catch((error: unknown) => raiseNotification('error', errorMessage(error)))
            }
        >
            Stop command
        </CommandButton>
    )
}
