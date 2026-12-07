import { switchAction } from '../../shared/git-actions'
import { previewAction, type CommandPreview } from './command-preview'

export function switchToCommitPreview(commitHash: string): CommandPreview {
    return previewAction(
        switchAction({ name: commitHash, isRemote: false, isCommit: true }),
        "Changes your files to match this commit. You'll be on no branch"
    )
}
