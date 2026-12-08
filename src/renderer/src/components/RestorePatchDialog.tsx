import { applyPatchAction, formatCommand, type PatchRequest } from '../../../shared/git-actions'
import { restorePatchTextOf } from '../restore-text'
import { RestoreAlert } from './RestoreAlert'

interface RestorePatchDialogProps {
    request: PatchRequest
    onRestore(): void
    onCancel(): void
}

export function RestorePatchDialog({
    request,
    onRestore,
    onCancel
}: RestorePatchDialogProps): React.JSX.Element {
    const text = restorePatchTextOf(request.change.path, request.pickedLineIndexes?.length ?? null)
    return (
        <RestoreAlert
            title={text.title}
            description={text.description}
            command={formatCommand(applyPatchAction('restore', '').typedArguments)}
            buttonLabel="Restore"
            onRestore={onRestore}
            onCancel={onCancel}
        />
    )
}
