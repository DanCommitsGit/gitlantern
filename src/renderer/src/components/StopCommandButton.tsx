import { stopCommandRow } from '../command-search/operation-search-actions'
import { useSearchActions } from '../command-search/use-search-actions'
import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'
import { STOP_PREVIEW } from '../operation-previews'
import { CommandButton } from './CommandButton'

interface StopCommandButtonProps {
    // Set to also list the button in Search commands, under this heading.
    searchHeading?: string
}

export function StopCommandButton({ searchHeading }: StopCommandButtonProps): React.JSX.Element {
    function stop(): void {
        window.api.stopCommand().catch((error: unknown) => raiseNotification('error', errorMessage(error)))
    }
    useSearchActions(searchHeading === undefined ? [] : [stopCommandRow(searchHeading, stop)])

    return (
        <CommandButton className="button flex-none" preview={STOP_PREVIEW} onClick={stop}>
            Stop command
        </CommandButton>
    )
}
