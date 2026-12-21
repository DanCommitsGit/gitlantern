import type { CheckpointScope } from './checkpoint'

const NOTHING: CheckpointScope = {
    branches: false,
    tags: false,
    stashes: false,
    index: false,
    remoteSettings: false,
    files: null
}

/** For staging and unstaging, which change only the index. */
export const STAGING_SCOPE: CheckpointScope = { ...NOTHING, index: true }

/** For actions that only move, create or delete branches, such as commit. */
export const BRANCH_SCOPE: CheckpointScope = { ...NOTHING, branches: true }

/** Tags are only read for the tag actions, so tags a pull or fetch brings in are never taken back. */
export const TAG_SCOPE: CheckpointScope = { ...NOTHING, tags: true }

/** For changing where a branch pulls from or pushes to, which only writes config. */
export const REMOTE_SETTINGS_SCOPE: CheckpointScope = { ...NOTHING, remoteSettings: true }

export const STASH_LIST_SCOPE: CheckpointScope = { ...NOTHING, stashes: true }

/** For actions that change only these files on disk, which may be untracked. */
export function filesScope(paths: readonly string[]): CheckpointScope {
    return { ...NOTHING, index: true, files: { allTracked: false, paths } }
}

/** For actions that can change branches, stashes, the index and any tracked file, and these untracked files. */
export function everythingScope(untrackedPaths: readonly string[] = []): CheckpointScope {
    return {
        branches: true,
        tags: false,
        stashes: true,
        index: true,
        remoteSettings: false,
        files: { allTracked: true, paths: untrackedPaths }
    }
}
