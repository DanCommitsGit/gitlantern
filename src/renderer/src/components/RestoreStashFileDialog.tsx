import { formatCommand, restoreFromStashAction } from '../../../shared/git-actions'
import type { FileChange, Stash } from '../../../shared/repository-types'
import { RestoreAlert } from './RestoreAlert'

interface RestoreStashFileDialogProps {
    stash: Stash
    file: FileChange
    onRestore(): void
    onCancel(): void
}

export function RestoreStashFileDialog({
    stash,
    file,
    onRestore,
    onCancel
}: RestoreStashFileDialogProps): React.JSX.Element {
    const isDeletion = file.status === 'D'
    return (
        <RestoreAlert
            title={`Restore ${file.path} from this stash?`}
            description={
                isDeletion
                    ? 'The stash deleted this file, so restoring deletes it from your folder.'
                    : "The stash's copy replaces any copy in your folder. The stash is kept."
            }
            command={formatCommand(restoreFromStashAction(stash.index, file).typedArguments)}
            buttonLabel="Restore"
            onRestore={onRestore}
            onCancel={onCancel}
        />
    )
}
