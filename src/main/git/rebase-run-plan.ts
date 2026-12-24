import type { RebaseCommitLine, RebaseLine } from '../../shared/rebase-list'

export interface RunPlan {
    // For a target that isn't a merge.
    command: 'pick' | 'reword' | 'edit'
    // Whether git asks for the new message at the target itself.
    rewords: boolean
    // The folded commit git asks for the new message at, when it doesn't ask at the target.
    squashedHash: string | undefined
    folds: { commitHash: string; command: 'drop' | 'squash' | 'fixup' }[]
}

/** How git's list writes a commit with the commits folded into it. A redundant fold is written as dropped. */
export function planRun(
    { target, folded }: { target: RebaseLine; folded: readonly RebaseCommitLine[] },
    {
        hasMessage,
        isMerge,
        redundantHashes
    }: { hasMessage: boolean; isMerge: boolean; redundantHashes: ReadonlySet<string> }
): RunPlan {
    const isEdit = target.kind === 'commit' && target.action === 'edit'
    const kept = folded.filter((line) => !redundantHashes.has(line.commitHash))
    // git asks for the message at the commit itself. For an edit, or a merge with commits folded in, it asks at the
    // last of those commits.
    // shortcut: an "edit" commit whose folded commits all change nothing keeps its message, until git has a way to ask.
    const rewords = hasMessage && !isEdit && (!isMerge || kept.length === 0)
    const squashedHash = hasMessage && !rewords ? kept.at(-1)?.commitHash : undefined
    return {
        command: isEdit ? 'edit' : rewords ? 'reword' : 'pick',
        rewords,
        squashedHash,
        folds: folded.map(({ commitHash }) => ({
            commitHash,
            command: redundantHashes.has(commitHash)
                ? 'drop'
                : commitHash === squashedHash
                  ? 'squash'
                  : 'fixup'
        }))
    }
}
