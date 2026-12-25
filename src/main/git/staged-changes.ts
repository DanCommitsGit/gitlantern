import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readGitFolders } from './git-folders'
import { readGitOutput, runGit, type GitRepository } from './run-git'
import { runWithIndex, withIndexCopy } from './temporary-index'
import { readTreeChanges } from './tree-changes'

/** What was staged on top of the commit HEAD pointed to. */
export interface StagedChanges {
    headHash: string
    indexTree: string
}

export async function readStagedChanges(repository: GitRepository, headHash: string): Promise<StagedChanges> {
    const tree = await withIndexCopy(repository, (indexCopy) =>
        runWithIndex(repository, indexCopy, ['write-tree'])
    )
    return { headHash, indexTree: tree.trim() }
}

/** What was staged when the stopped rebase set the changes aside, or null when it set none aside. */
export async function readAutostashedChanges(repository: GitRepository): Promise<StagedChanges | null> {
    const [gitFolder] = await readGitFolders(repository)
    const autostash = await readFile(join(gitFolder, 'rebase-merge', 'autostash'), 'utf8').catch(() => null)
    if (autostash === null) return null
    // A stash's first parent is the commit it was made on, and its second holds the index.
    const stash = autostash.trim()
    const [headHash, indexTree] = (
        await readGitOutput(repository, ['rev-parse', `${stash}^1`, `${stash}^2^{tree}`])
    ).split('\n')
    return { headHash, indexTree }
}

/**
 * Stages again what was staged, on top of the current HEAD. Leaves the index as it is when the staged changes don't
 * apply there.
 */
export async function stageAgain(
    repository: GitRepository,
    { headHash, indexTree }: StagedChanges
): Promise<void> {
    const patch = await runGit({
        ...repository,
        gitArguments: ['diff-tree', '-p', '--binary', '--full-index', headHash, indexTree]
    })
    if (patch.exitCode !== 0 || patch.stdout.length === 0) return
    const stagedTree = await applyToHead(repository, patch.stdout)
    if (stagedTree === null) return

    // Only the staged entries are written, so the other entries keep their file times and skip-worktree marks.
    const changes = await readTreeChanges(repository, 'HEAD', stagedTree)
    const lines = [...changes].map(([path, { entry }]) =>
        entry === null
            ? `0 ${'0'.repeat(headHash.length)}\t${path}\0`
            : `${entry.mode} ${entry.hash}\t${path}\0`
    )
    await runGit({
        ...repository,
        gitArguments: ['update-index', '-z', '--index-info'],
        stdin: Buffer.from(lines.join(''), 'latin1')
    })
    await runGit({ ...repository, gitArguments: ['update-index', '-q', '--refresh'] })
}

// The tree of HEAD with the patch applied, built in a temporary index, or null when the patch doesn't apply.
async function applyToHead(repository: GitRepository, patch: Buffer): Promise<string | null> {
    const folder = await mkdtemp(join(tmpdir(), 'gitlantern-index-'))
    try {
        const environment = { GIT_INDEX_FILE: join(folder, 'index') }
        const run = (gitArguments: string[], stdin?: Buffer): ReturnType<typeof runGit> =>
            runGit({ ...repository, gitArguments, stdin, environment })
        if ((await run(['read-tree', 'HEAD'])).exitCode !== 0) return null
        if ((await run(['apply', '--cached', '--whitespace=nowarn'], patch)).exitCode !== 0) return null
        const tree = await run(['write-tree'])
        return tree.exitCode === 0 ? tree.stdout.toString().trim() : null
    } finally {
        await rm(folder, { recursive: true, force: true })
    }
}
