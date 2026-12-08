import { formatCommand, restoreFilesAction } from '../../../shared/git-actions'
import type { FileChange } from '../../../shared/repository-types'
import { trashNameOf } from '../../../shared/trash-name'
import { restoreTextOf } from '../restore-text'
import { RestoreAlert } from './RestoreAlert'

interface RestoreDialogProps {
    changes: FileChange[]
    onRestore(): void
    onCancel(): void
}

export function RestoreDialog({ changes, onRestore, onCancel }: RestoreDialogProps): React.JSX.Element {
    const text = restoreTextOf(changes, trashNameOf(window.api.platform))
    return (
        <RestoreAlert
            title={text.title}
            description={text.description}
            command={
                text.trackedPaths.length > 0
                    ? formatCommand(restoreFilesAction(text.trackedPaths).typedArguments)
                    : null
            }
            buttonLabel={text.buttonLabel}
            onRestore={onRestore}
            onCancel={onCancel}
        />
    )
}
