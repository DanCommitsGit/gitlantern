import { AlertDialog } from '@base-ui/react/alert-dialog'
import { formatCommand, pullAction, pushAction, type PullMode } from '../../../shared/git-actions'
import { commitCount } from '../commit-count'
import { DimWindowControls } from './DimWindowControls'

const CHOICES: { mode: PullMode; title: string; label: string; primary: boolean }[] = [
    { mode: 'rebase', title: 'Put your commits on top', label: 'Rebase and push', primary: true },
    { mode: 'merge', title: 'Join them with a merge commit', label: 'Merge and push', primary: false }
]

interface DivergedPushDialogProps {
    branchName: string
    upstream: string
    ahead: number
    behind: number
    onPullThenPush(mode: PullMode): void
    onOverwrite(): void
    onCancel(): void
}

export function DivergedPushDialog({
    branchName,
    upstream,
    ahead,
    behind,
    onPullThenPush,
    onOverwrite,
    onCancel
}: DivergedPushDialogProps): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">Both sides have changes</AlertDialog.Title>
                    <AlertDialog.Description>
                        {branchName} has {commitCount(ahead)} that {upstream} doesn&apos;t, and {upstream} has{' '}
                        {commitCount(behind)} that {branchName} doesn&apos;t. Bring{' '}
                        {behind === 1 ? 'that commit' : 'those commits'} into {branchName} first, then push.
                    </AlertDialog.Description>
                    {CHOICES.map(({ mode, title, label, primary }) => (
                        <div key={mode} className="flex items-start gap-3 rounded-md border border-line p-3">
                            <div className="flex min-w-0 flex-1 flex-col gap-1">
                                <span className="font-medium">{title}</span>
                                <span className="command-box whitespace-pre-wrap">
                                    {formatCommand(pullAction(mode).typedArguments)}
                                    {'\n'}
                                    {formatCommand(pushAction(null).typedArguments)}
                                </span>
                            </div>
                            <button
                                className={`button flex-none ${primary ? 'button-primary' : ''}`}
                                type="button"
                                onClick={() => onPullThenPush(mode)}
                            >
                                {label}
                            </button>
                        </div>
                    ))}
                    <div className="flex items-center gap-2">
                        <button
                            className="button button-quiet text-danger"
                            type="button"
                            onClick={onOverwrite}
                        >
                            Overwrite {upstream}…
                        </button>
                        <span className="flex-1" />
                        <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
