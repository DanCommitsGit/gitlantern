import { runGit, type GitRepository } from './run-git'

export interface TreeMerge {
    // Git can call a merge conflicted and name no file, as when it can't tell where a renamed folder went.
    isClean: boolean
    tree: string
    // Each conflicted file's stages, as "mode hash stage<tab>path" with the path as the latin1 reading of its bytes.
    conflicts: string[]
}

/** Merges two commits without touching the index or any file. */
export async function mergeCommits(
    repository: GitRepository,
    oursCommit: string,
    theirsCommit: string
): Promise<TreeMerge> {
    const result = await runGit({
        ...repository,
        gitArguments: [
            'merge-tree',
            '--write-tree',
            '-z',
            '--no-messages',
            // git's rebase can merge two commits that share no history, once it has made both again.
            '--allow-unrelated-histories',
            oursCommit,
            theirsCommit
        ]
    })
    // 1 means conflicts.
    if (result.exitCode > 1) throw new Error(result.stderr.toString().trim())
    const [tree, ...conflicts] = result.stdout.toString('latin1').split('\0')
    const isClean = result.exitCode === 0
    return { isClean, tree, conflicts: conflicts.filter((conflict) => conflict !== '') }
}

export function conflictPath(conflict: string): string {
    return conflict.slice(conflict.indexOf('\t') + 1)
}
