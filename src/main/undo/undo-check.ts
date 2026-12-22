import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { countOf, pathsText } from '../../shared/count-text'
import { runGit, type GitRepository } from '../git/run-git'
import type { Checkpoint } from './checkpoint'
import { changedPaths, isSameHead, type CheckpointDifference } from './checkpoint-difference'
import { gainedNameOnlyPaths, shortRefName, type Restore } from './undo-plan'

async function changedSince(
    repository: GitRepository,
    nowTree: string | null,
    expectedTree: string | null,
    paths: Iterable<string>
): Promise<string[]> {
    const changes = await changedPaths(repository, nowTree, expectedTree)
    return [...paths].filter((path) => changes.has(path))
}

function refChangeReason(ref: string): string {
    return ref.startsWith('refs/tags/')
        ? `tag ${shortRefName(ref)} was changed afterward`
        : `${shortRefName(ref)} was moved afterward`
}

// What a key read by readRemoteSettings sets, such as "where main pushes". git config lowercases the variable name but
// keeps the branch name's case, and a branch name can hold dots.
function settingDescription(name: string): string {
    const branchName = name.slice('branch.'.length, name.lastIndexOf('.'))
    return name.endsWith('.pushremote') ? `where ${branchName} pushes` : `where ${branchName} pulls from`
}

async function commitCount(repository: GitRepository, revisions: string[]): Promise<number | null> {
    const result = await runGit({ ...repository, gitArguments: ['rev-list', '--count', ...revisions, '--'] })
    return result.exitCode === 0 ? Number(result.stdout.toString().trim()) : null
}

/**
 * Taking commits off a branch after they reached its upstream would need a force push to match, which Undo and Redo
 * never do. Commits that were already on the upstream when the action ran, as after a pull, can be taken off.
 */
async function publishedLossReason(
    repository: GitRepository,
    now: Checkpoint,
    { from, to }: Restore,
    difference: CheckpointDifference
): Promise<string | null> {
    for (const ref of difference.refNames) {
        const fromHash = from.refs[ref]
        const toHash = to.refs[ref]
        const upstream = from.upstreams[ref]
        const upstreamNow = now.upstreamCommits[ref]
        if (!ref.startsWith('refs/heads/') || fromHash === undefined || toHash === undefined) continue
        if (upstream === undefined || upstreamNow === undefined) continue
        const upstreamThen = from.upstreamCommits[ref]
        const unpublishedThen = await commitCount(repository, [
            fromHash,
            `^${toHash}`,
            ...(upstreamThen === undefined ? [] : [`^${upstreamThen}`])
        ])
        const unpublishedNow = await commitCount(repository, [fromHash, `^${toHash}`, `^${upstreamNow}`])
        if (unpublishedThen !== null && unpublishedNow !== null && unpublishedNow < unpublishedThen)
            return `${shortRefName(ref)} would lose commits that are already on ${upstream}`
    }
    return null
}

/** The upstream branches in `to` that no longer exist, so Undo or Redo can't set a recreated branch to follow them. */
export async function missingUpstreamsOf(repository: GitRepository, { to }: Restore): Promise<Set<string>> {
    const missing = new Set<string>()
    for (const upstream of new Set(Object.values(to.upstreams))) {
        const result = await runGit({
            ...repository,
            gitArguments: ['rev-parse', '--verify', '--quiet', '--end-of-options', `${upstream}^{commit}`]
        })
        if (result.exitCode !== 0) missing.add(upstream)
    }
    return missing
}

/**
 * Why Undo or Redo can't run: a part of the repository that Undo or Redo would change differs from `restore.from`, an untracked
 * file is where it would write one, or a branch would lose commits that its upstream already has. Null when it can run.
 * `now` must be read with the same scope as the checkpoints.
 */
export async function refusalReason(
    repository: GitRepository,
    now: Checkpoint,
    restore: Restore,
    difference: CheckpointDifference
): Promise<string | null> {
    const { from } = restore
    if (difference.head && !isSameHead(now.head, from.head)) {
        return now.head !== null && 'branch' in now.head && from.head !== null && 'branch' in from.head
            ? 'you switched branches afterward'
            : 'the current commit moved afterward'
    }
    const movedRef = difference.refNames.find((ref) => now.refs[ref] !== from.refs[ref])
    if (movedRef !== undefined) return refChangeReason(movedRef)
    const changedSetting = difference.settingNames.find((name) => now.settings[name] !== from.settings[name])
    if (changedSetting !== undefined) return `${settingDescription(changedSetting)} was changed afterward`
    if (difference.stashes) {
        const hashesOf = (checkpoint: Checkpoint): string =>
            (checkpoint.stashes ?? []).map((stash) => stash.hash).join()
        if (hashesOf(now) !== hashesOf(from)) return 'the stashes changed afterward'
    }
    // Git can't put the name of a missing file in the index. Files that Undo or Redo writes needn't exist yet.
    const missingFiles = gainedNameOnlyPaths(restore).filter(
        (path) => !restore.files.has(path) && !existsSync(resolve(repository.repositoryPath, path))
    )
    const changedFiles = [
        ...(await changedSince(repository, now.fileTree, from.fileTree, restore.files.keys())),
        ...missingFiles
    ]
    if (changedFiles.length > 0)
        return `${pathsText(changedFiles)} ${changedFiles.length === 1 ? 'was' : 'were'} changed afterward`
    const changedStaged = await changedSince(repository, now.indexTree, from.indexTree, difference.indexPaths)
    if (changedStaged.length > 0)
        return `the staged changes to ${pathsText(changedStaged)} were changed afterward`
    // A file `from` doesn't have, but that is on disk now, is untracked and would be overwritten.
    const inTheWay = [...restore.files]
        .filter(
            ([path, fileChange]) => fileChange === 'A' && existsSync(resolve(repository.repositoryPath, path))
        )
        .map(([path]) => path)
    if (inTheWay.length > 0)
        return inTheWay.length === 1
            ? `an untracked ${inTheWay[0]} is in the way`
            : `${countOf(inTheWay.length, 'untracked file')} are in the way`
    return publishedLossReason(repository, now, restore, difference)
}
