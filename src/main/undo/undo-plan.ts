import {
    deleteBranchAction,
    deleteTagAction,
    dropStashAction,
    resetAction,
    setConfigAction,
    setUpstreamAction,
    storeStashAction,
    trackNamesAction,
    unsetConfigAction,
    type GitAction
} from '../../shared/git-actions'
import { shortHashOf } from '../../shared/short-hash'
import type { UndoDirection } from '../../shared/undo'
import type { Checkpoint } from './checkpoint'
import type { CheckpointDifference, PathChange } from './checkpoint-difference'
import {
    deleteUntrackedAction,
    detachHeadAtAction,
    forceBranchAction,
    forceTagAction,
    pointHeadAtBranchAction,
    restoreFilesFromAction,
    restoreStagedFromAction,
    setRefAction
} from './undo-actions'

/** The checkpoints around one action, and what differs between them. */
export interface RecordedChange {
    before: Checkpoint
    after: Checkpoint
    difference: CheckpointDifference
}

/** `from` is the repository as Undo or Redo expects to find it, and `to` is the repository after Undo or Redo runs. */
export interface Restore {
    from: Checkpoint
    to: Checkpoint
    // Each changed file, and how the file in `to` differs from the one in `from`.
    files: Map<string, PathChange>
    // The changed files that are untracked in `from`.
    untrackedInFrom: Set<string>
}

const OPPOSITE_CHANGE: Record<PathChange, PathChange> = { A: 'D', D: 'A', M: 'M' }

export function restoreOf(change: RecordedChange, direction: UndoDirection): Restore {
    const { before, after, difference } = change
    if (direction === 'redo') {
        return {
            from: before,
            to: after,
            files: difference.files,
            untrackedInFrom: difference.untrackedBefore
        }
    }
    return {
        from: after,
        to: before,
        files: new Map(
            [...difference.files].map(([path, fileChange]) => [path, OPPOSITE_CHANGE[fileChange]])
        ),
        untrackedInFrom: difference.untrackedAfter
    }
}

export function shortRefName(ref: string): string {
    return ref.replace(/^refs\/(heads|tags)\//, '')
}

// The branch or short commit hash HEAD is on in `checkpoint`.
function headNameOf({ head }: Checkpoint): string | null {
    if (head === null) return null
    if ('branch' in head) return shortRefName(head.branch)
    return 'commit' in head ? shortHashOf(head.commit) : null
}

/** The files with only their name in the index in `to`, but not in `from`. */
export function gainedNameOnlyPaths({ from, to }: Pick<Restore, 'from' | 'to'>): string[] {
    return to.nameOnlyPaths.filter((path) => !from.nameOnlyPaths.includes(path))
}

function fileActions({ to, files, untrackedInFrom }: Restore): GitAction[] {
    const restoredPaths: string[] = []
    const untrackedPaths: string[] = []
    for (const [path, fileChange] of files) {
        // git restore only deletes a file the index has, so an untracked one is deleted with git clean.
        if (fileChange === 'D' && untrackedInFrom.has(path)) untrackedPaths.push(path)
        else restoredPaths.push(path)
    }
    return [
        ...(restoredPaths.length > 0 && to.fileTree !== null
            ? [restoreFilesFromAction(to.fileTree, restoredPaths)]
            : []),
        ...(untrackedPaths.length > 0 ? [deleteUntrackedAction(untrackedPaths)] : [])
    ]
}

// Drops the stashes `to` doesn't have, from the oldest so the newer ones keep their places, then stores the ones it
// lacks, oldest first so they keep their order. A stored stash comes back as the newest.
function stashActions({ from, to }: Restore): GitAction[] {
    const fromStashes = from.stashes ?? []
    const toStashes = to.stashes ?? []
    const toHashes = new Set(toStashes.map((stash) => stash.hash))
    const fromHashes = new Set(fromStashes.map((stash) => stash.hash))
    const drops = fromStashes
        .map((stash, index) => ({ stash, index }))
        .filter(({ stash }) => !toHashes.has(stash.hash))
        .reverse()
        .map(({ index }) => dropStashAction(index))
    // The message is the one `git stash list` showed, so the stash reads the same once it's back.
    const stores = toStashes
        .filter((stash) => !fromHashes.has(stash.hash))
        .reverse()
        .map((stash) => storeStashAction(stash.hash, stash.message))
    return [...drops, ...stores]
}

/**
 * Moves HEAD first, so the branch it pointed to can then be moved or deleted. The branch HEAD ends on is created or
 * moved before HEAD points to it, since git won't force-move the branch HEAD points to.
 */
function refActions(
    { from, to }: Restore,
    direction: UndoDirection,
    difference: CheckpointDifference,
    missingUpstreams: ReadonlySet<string>
): GitAction[] {
    const actions: GitAction[] = []
    const handled = new Set<string>()
    const headBranch = to.head !== null && 'branch' in to.head ? to.head.branch : null
    // A branch Undo or Redo creates again follows the branch it followed before, if that branch still exists.
    const setUpstreamIfCreated = (ref: string, hash: string | null): void => {
        const upstream = to.upstreams[ref]
        if (
            hash !== null &&
            from.refs[ref] === undefined &&
            upstream !== undefined &&
            !missingUpstreams.has(upstream)
        )
            actions.push(setUpstreamAction(shortRefName(ref), upstream))
    }

    if (difference.head && to.head !== null) {
        if (headBranch !== null) {
            const hash = to.refs[headBranch]
            if (difference.refNames.includes(headBranch) && hash !== undefined) {
                actions.push(forceBranchAction(shortRefName(headBranch), hash))
                setUpstreamIfCreated(headBranch, hash)
                handled.add(headBranch)
            }
            actions.push(pointHeadAtBranchAction(direction, headNameOf(from), headBranch))
        } else if ('commit' in to.head) {
            actions.push(detachHeadAtAction(direction, headNameOf(from), to.head.commit))
        }
    }

    for (const ref of difference.refNames) {
        if (handled.has(ref)) continue
        const hash = to.refs[ref] ?? null
        const name = shortRefName(ref)
        if (ref.startsWith('refs/tags/')) {
            actions.push(hash === null ? deleteTagAction(name) : forceTagAction(name, hash))
            continue
        }
        if (ref === headBranch) {
            // git reset needs a commit on both sides; a branch with no commits yet is set directly.
            const fromHash = from.refs[ref]
            actions.push(
                hash === null || fromHash === undefined
                    ? setRefAction(direction, ref, hash)
                    : resetAction({ mode: 'soft', commitHash: hash })
            )
        } else {
            actions.push(hash === null ? deleteBranchAction(name, true) : forceBranchAction(name, hash))
        }
        setUpstreamIfCreated(ref, hash)
    }
    return actions
}

function settingActions({ to }: Restore, difference: CheckpointDifference): GitAction[] {
    return difference.settingNames.map((name) =>
        to.settings[name] === undefined ? unsetConfigAction(name) : setConfigAction(name, to.settings[name])
    )
}

/**
 * The commands that bring the repository from `restore.from` to `restore.to`. Files come first and refs last, since
 * writing files is what fails most often, as on a file another program has locked, and a failure then leaves the
 * branches where they were.
 */
export function planRestore(
    change: RecordedChange,
    direction: UndoDirection,
    missingUpstreams: ReadonlySet<string> = new Set()
): GitAction[] {
    const restore = restoreOf(change, direction)
    const { difference } = change
    const { from, to } = restore
    const gainedNames = gainedNameOnlyPaths(restore)
    const lostNames = gainedNameOnlyPaths({ from: to, to: from })
    return [
        // Taken out of the index before the files are deleted, since git clean keeps a file the index names.
        ...(lostNames.length > 0 && to.indexTree !== null
            ? [restoreStagedFromAction(to.indexTree, lostNames)]
            : []),
        ...fileActions(restore),
        ...(difference.indexPaths.length > 0 && to.indexTree !== null
            ? [restoreStagedFromAction(to.indexTree, difference.indexPaths)]
            : []),
        ...(gainedNames.length > 0 ? [trackNamesAction(gainedNames)] : []),
        ...(difference.stashes ? stashActions(restore) : []),
        ...refActions(restore, direction, difference, missingUpstreams),
        ...settingActions(restore, difference)
    ]
}
