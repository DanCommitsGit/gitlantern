import type { CommandRecord } from '../../shared/command-record'
import {
    applyPatchAction,
    formatCommand,
    stashPatchAction,
    storeStashAction,
    type ApplyOperation,
    type PatchRequest
} from '../../shared/git-actions'
import { readPickedPatch } from './apply-patch'
import { runAction } from './run-action'
import { readGitOutput, runGit, type GitRepository } from './run-git'
import { runWithIndex, withIndexCopy } from './temporary-index'

const NO_STASH = 'No stash was made.'

// A tree of HEAD with the patch applied.
async function writePatchedTree(repository: GitRepository, path: string, patch: string): Promise<string> {
    return withIndexCopy(repository, async (indexFile) => {
        await runWithIndex(repository, indexFile, ['read-tree', 'HEAD'])
        try {
            await runWithIndex(
                repository,
                indexFile,
                ['apply', '--cached', '--whitespace=nowarn', '-'],
                patch
            )
        } catch {
            throw new Error(`Git can't separate these lines from the staged changes in ${path}. ${NO_STASH}`)
        }
        return (await runWithIndex(repository, indexFile, ['write-tree'])).trim()
    })
}

// Makes the two commits of a stash: an index commit, then a commit of `tree` on top of it and HEAD.
async function writeStashCommit(
    repository: GitRepository,
    tree: string,
    isStaged: boolean
): Promise<{ hash: string; message: string }> {
    const head = (await readGitOutput(repository, ['log', '-1', '--format=%h %s', 'HEAD'])).trim()
    const branch = await runGit({
        ...repository,
        gitArguments: ['symbolic-ref', '--short', '-q', 'HEAD']
    })
    const on = `${branch.stdout.toString().trim() || '(no branch)'}: ${head}`
    const commit = async (commitTree: string, parents: string[], message: string): Promise<string> => {
        const parentArguments = parents.flatMap((parent) => ['-p', parent])
        const output = await readGitOutput(repository, [
            'commit-tree',
            commitTree,
            ...parentArguments,
            '-m',
            message
        ])
        return output.trim()
    }
    const indexCommit = await commit(isStaged ? tree : 'HEAD^{tree}', ['HEAD'], `index on ${on}`)
    const message = `WIP on ${on}`
    return { hash: await commit(tree, ['HEAD', indexCommit], message), message }
}

/**
 * Moves a hunk or some of its lines into a new stash. `git stash push --staged` fails on lines next to other changes, so
 * this builds the stash commit itself and then removes the lines.
 */
export async function stashPatch(repository: GitRepository, request: PatchRequest): Promise<CommandRecord> {
    const { change } = request
    if (change.status === '?') throw new Error(`${change.path} is a new file, so stash the whole file`)
    const isStaged = request.operation === 'stash-staged'
    const patchOf = await readPickedPatch(repository, request, isStaged)
    const removedFrom: ApplyOperation[] = isStaged ? ['unstage', 'restore'] : ['restore']
    const removals = removedFrom.map((operation) => applyPatchAction(operation, patchOf('reverse')))

    // Every removal has to fit before the stash is made.
    for (const removal of removals) {
        const check = await runGit({
            ...repository,
            gitArguments: ['apply', '--check', ...removal.gitArguments.slice(1)],
            stdin: removal.stdin
        })
        if (check.exitCode !== 0) {
            throw new Error(`Git can't take these lines out of ${change.path}. ${NO_STASH}`)
        }
    }

    const tree = await writePatchedTree(repository, change.path, patchOf('forward'))
    const stash = await writeStashCommit(repository, tree, isStaged)
    const records = [await runAction(repository, storeStashAction(stash.hash, stash.message))]
    for (const removal of removals) {
        if (records.some((record) => record.exitCode !== 0)) break
        records.push(await runAction(repository, removal))
    }

    // One entry in the command history, under the command you'd type.
    return {
        ...records[0],
        typedCommand: formatCommand(stashPatchAction([change.path]).typedArguments),
        ranCommand: records.map((record) => record.ranCommand).join(' && '),
        exactCommand: records.map((record) => record.exactCommand).join(' && '),
        differsFromTyped: true,
        exitCode: records.find((record) => record.exitCode !== 0)?.exitCode ?? 0,
        output: records
            .map((record) => record.output)
            .filter(Boolean)
            .join('\n'),
        finishedAt: Date.now()
    }
}
