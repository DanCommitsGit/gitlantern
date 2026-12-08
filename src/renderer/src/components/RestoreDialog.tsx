import type { CommandRecord } from '../../../shared/command-record'
import { formatCommand, restoreFilesAction } from '../../../shared/git-actions'
import type { FileChange } from '../../../shared/repository-types'
import { trashNameOf } from '../../../shared/trash-name'
import { restoreTextOf } from '../restore-text'
import { RestoreAlert } from './RestoreAlert'

interface RestoreDialogProps {
    changes: FileChange[]
    runCommand(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null>
    onClose(): void
}

export function RestoreDialog({ changes, runCommand, onClose }: RestoreDialogProps): React.JSX.Element {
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
            onRestore={() => {
                onClose()
                const paths = changes.map((change) => change.path)
                void runCommand(() => window.api.restoreFiles(paths))
            }}
            onCancel={onClose}
        />
    )
}
