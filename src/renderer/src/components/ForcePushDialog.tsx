import { AlertDialog } from '@base-ui/react/alert-dialog'
import { forcePushAction, formatCommand } from '../../../shared/git-actions'
import type { RemoteOnlyCommits } from '../../../shared/repository-types'
import { DimWindowControls } from './DimWindowControls'

function describeReplacing(remote: RemoteOnlyCommits, upstream: string): { title: string; body: string } {
    const [first] = remote.commits
    if (remote.commits.length === 1) {
        return {
            title: `Replace ${first.shortHash} on ${upstream}?`,
            body: `You amended ${first.shortHash} after pushing it. Pushing now replaces it on ${upstream} with ${remote.headShortHash}. Anyone who already pulled ${first.shortHash} will need to update their copy.`
        }
    }
    return {
        title: `Replace ${remote.commits.length} commits on ${upstream}?`,
        body: `You changed these commits after pushing them. Pushing now replaces them on ${upstream}. Anyone who already pulled them will need to update their copy.`
    }
}

function describeRemoving(remote: RemoteOnlyCommits, upstream: string): { title: string; body: string } {
    const [first] = remote.commits
    return remote.commits.length === 1
        ? {
              title: `Overwrite ${upstream}?`,
              body: `Pushing now removes ${first.shortHash} "${first.summary}" from ${upstream}.`
          }
        : {
              title: `Overwrite ${upstream}?`,
              body: `Pushing now removes ${remote.commits.length} commits from ${upstream}, the newest being ${first.shortHash} "${first.summary}".`
          }
}

interface ForcePushDialogProps {
    upstream: string
    remote: RemoteOnlyCommits
    onForcePush(checkIncludes: boolean): void
    onCancel(): void
}

// Confirms a force push. Says the remote commits were replaced here, or that the push removes them.
export function ForcePushDialog({
    upstream,
    remote,
    onForcePush,
    onCancel
}: ForcePushDialogProps): React.JSX.Element {
    const { title, body } = remote.replacedHere
        ? describeReplacing(remote, upstream)
        : describeRemoving(remote, upstream)

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">{title}</AlertDialog.Title>
                    <AlertDialog.Description>{body}</AlertDialog.Description>
                    <span className="command-box">
                        {formatCommand(
                            forcePushAction(remote.upstreamTarget, remote.replacedHere).typedArguments
                        )}
                    </span>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                        <button
                            className="button button-danger"
                            type="button"
                            onClick={() => onForcePush(remote.replacedHere)}
                        >
                            Force push
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
