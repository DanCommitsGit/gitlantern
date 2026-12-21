import { runGit, type GitRepository } from '../git/run-git'
import type { Checkpoint, Head } from './checkpoint'

/** How a path differs in a later tree: added, modified or deleted. */
export type PathChange = 'A' | 'M' | 'D'

/** What changed between the checkpoints before and after an action. */
export interface CheckpointDifference {
    head: boolean
    refNames: string[]
    // Config keys whose values changed, or that were added or removed.
    settingNames: string[]
    stashes: boolean
    indexPaths: string[]
    // Each file that changed on disk, and how the file after the action differs from the file before it.
    files: Map<string, PathChange>
    // The changed files that were on disk but not in the index before the action.
    untrackedBefore: Set<string>
    // The changed files that were on disk but not in the index after the action.
    untrackedAfter: Set<string>
}

/** The paths that differ between two trees, and how each differs in `toTree`. */
export async function changedPaths(
    repository: GitRepository,
    fromTree: string | null,
    toTree: string | null
): Promise<Map<string, PathChange>> {
    const changes = new Map<string, PathChange>()
    if (fromTree === null || toTree === null || fromTree === toTree) return changes
    const result = await runGit({
        ...repository,
        gitArguments: ['diff-tree', '-r', '-z', '--no-renames', '--name-status', fromTree, toTree]
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    const fields = result.stdout.toString().split('\0')
    for (let index = 0; index + 1 < fields.length; index += 2) {
        const status = fields[index]
        changes.set(fields[index + 1], status === 'A' || status === 'D' ? status : 'M')
    }
    return changes
}

export function isSameHead(first: Head | null, second: Head | null): boolean {
    if (first === null || second === null) return first === second
    return 'branch' in first
        ? 'branch' in second && first.branch === second.branch
        : 'commit' in second && first.commit === second.commit
}

function changedRefNames(before: Checkpoint, after: Checkpoint): string[] {
    const names = new Set([...Object.keys(before.refs), ...Object.keys(after.refs)])
    return [...names].filter((name) => before.refs[name] !== after.refs[name]).sort()
}

function changedSettingNames(before: Checkpoint, after: Checkpoint): string[] {
    const names = new Set([...Object.keys(before.settings), ...Object.keys(after.settings)])
    return [...names].filter((name) => before.settings[name] !== after.settings[name]).sort()
}

function isSameStashList(before: Checkpoint, after: Checkpoint): boolean {
    const beforeHashes = before.stashes?.map((stash) => stash.hash) ?? []
    const afterHashes = after.stashes?.map((stash) => stash.hash) ?? []
    return beforeHashes.join() === afterHashes.join()
}

async function untrackedAmong(
    repository: GitRepository,
    checkpoint: Checkpoint,
    paths: Map<string, PathChange>
): Promise<Set<string>> {
    if (paths.size === 0) return new Set()
    const onlyOnDisk = await changedPaths(repository, checkpoint.indexTree, checkpoint.fileTree)
    return new Set(
        [...onlyOnDisk].filter(([path, change]) => change === 'A' && paths.has(path)).map(([path]) => path)
    )
}

export async function differenceOf(
    repository: GitRepository,
    before: Checkpoint,
    after: Checkpoint
): Promise<CheckpointDifference> {
    const [indexChanges, files] = await Promise.all([
        changedPaths(repository, before.indexTree, after.indexTree),
        changedPaths(repository, before.fileTree, after.fileTree)
    ])
    const [untrackedBefore, untrackedAfter] = await Promise.all([
        untrackedAmong(repository, before, files),
        untrackedAmong(repository, after, files)
    ])
    return {
        head: !isSameHead(before.head, after.head),
        refNames: changedRefNames(before, after),
        settingNames: changedSettingNames(before, after),
        stashes: !isSameStashList(before, after),
        indexPaths: [...indexChanges.keys()],
        files,
        untrackedBefore,
        untrackedAfter
    }
}

export function isEmptyDifference(difference: CheckpointDifference): boolean {
    return (
        !difference.head &&
        difference.refNames.length === 0 &&
        difference.settingNames.length === 0 &&
        !difference.stashes &&
        difference.indexPaths.length === 0 &&
        difference.files.size === 0
    )
}
