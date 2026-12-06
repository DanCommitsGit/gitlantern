import { pushTagAction } from '../../shared/git-actions'
import { previewAction, type CommandPreview } from './command-preview'

export function pushTagPreview(remote: string, tagName: string): CommandPreview {
    return previewAction(pushTagAction(remote, tagName), `Uploads this tag to ${remote}`)
}
