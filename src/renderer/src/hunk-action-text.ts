import { applyPatchAction, type PatchOperation } from '../../shared/git-actions'
import { previewAction, type CommandPreview } from './command-preview'
import { countOf } from '../../shared/count-text'

const VERBS: Record<PatchOperation, string> = { stage: 'Stage', unstage: 'Unstage', restore: 'Restore' }

// lineCount is null for a whole hunk.
function pickedName(lineCount: number | null): string {
    if (lineCount === null) return 'this hunk'
    return lineCount === 1 ? 'this line' : 'these lines'
}

/** A button label such as "Stage hunk" or "Restore 3 lines…". lineCount is null for a whole hunk. */
export function hunkActionLabel(operation: PatchOperation, lineCount: number | null): string {
    const picked = lineCount === null ? 'hunk' : countOf(lineCount, 'line')
    return `${VERBS[operation]} ${picked}${operation === 'restore' ? '…' : ''}`
}

export function hunkActionPreview(operation: PatchOperation, lineCount: number | null): CommandPreview {
    const picked = pickedName(lineCount)
    const explanations: Record<PatchOperation, string> = {
        stage: `Puts ${picked} in the next commit`,
        unstage: `Takes ${picked} out of the next commit and keeps your file as it is`,
        restore: `Throws away the unstaged changes in ${picked}`
    }
    return previewAction(applyPatchAction(operation, ''), explanations[operation])
}
