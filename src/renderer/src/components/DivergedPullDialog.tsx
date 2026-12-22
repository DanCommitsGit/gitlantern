import { AlertDialog } from '@base-ui/react/alert-dialog'
import { formatCommand, type PullMode } from '../../../shared/git-actions'
import type { DivergedPull } from '../../../shared/gitlantern-api'
import { pullActionOf } from '../../../shared/pull-target'
import type { RepositoryStatus } from '../../../shared/repository-types'
import { commitCount } from '../commit-count'
import { DimWindowControls } from './DimWindowControls'

const CHOICES: { mode: PullMode; label: string }[] = [
    { mode: 'merge', label: 'Merge' },
    { mode: 'rebase', label: 'Rebase' }
]

interface DivergedPullDialogProps {
    branchName: string
    status: RepositoryStatus
    /** The remote the refused pull named, when it wasn't the upstream's. */
    remote: string | undefined
    diverged: DivergedPull
    onChoose(mode: PullMode): void
    onCancel(): void
}

export function DivergedPullDialog({
    branchName,
    status,
    remote,
    diverged: { remoteBranch, ahead, behind },
    onChoose,
    onCancel
}: DivergedPullDialogProps): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">Both sides have changes</AlertDialog.Title>
                    <AlertDialog.Description>
                        {branchName} has {commitCount(ahead)} that {remoteBranch} doesn&apos;t, and{' '}
                        {remoteBranch} has {commitCount(behind)} that {branchName} doesn&apos;t.
                    </AlertDialog.Description>
                    {CHOICES.map(({ mode, label }) => (
                        <div key={mode} className="flex items-center gap-3">
                            <button
                                className="button w-20 flex-none"
                                type="button"
                                onClick={() => onChoose(mode)}
                            >
                                {label}
                            </button>
                            <span className="command-box min-w-0 flex-1">
                                {formatCommand(pullActionOf(status, mode, remote).typedArguments)}
                            </span>
                        </div>
                    ))}
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
