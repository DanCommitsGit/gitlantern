import { countOf } from '../../../shared/count-text'
import { ConfirmDiscardDialog } from '../components/ConfirmDiscardDialog'

export function DiscardChangesDialog({
    changeCount,
    onDiscard,
    onKeepEditing
}: {
    changeCount: number
    onDiscard(): void
    onKeepEditing(): void
}): React.JSX.Element {
    return (
        <ConfirmDiscardDialog
            title="Discard unsaved changes?"
            onDiscard={onDiscard}
            onKeepEditing={onKeepEditing}
        >
            {countOf(changeCount, 'change')} to System settings {changeCount === 1 ? "hasn't" : "haven't"}{' '}
            been saved.
        </ConfirmDiscardDialog>
    )
}
