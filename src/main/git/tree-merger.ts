import { GitStream, type TakeAnswer } from './git-stream'
import { isGitVersionAtLeast } from './git-version'
import { mergeCommits, type TreeMerge } from './merge-trees'
import { readGitOutput, type GitRepository } from './run-git'
import {
    parseChanges,
    writeThrowawayCommits,
    writeTrees,
    type PendingTree,
    type TreeChanges
} from './tree-changes'

// "<1 when clean, else 0>", the tree and each conflicted stage, each ending with NUL, then one more NUL.
const takeMerge: TakeAnswer<TreeMerge> = (output) => {
    const fields = output.split('\0')
    const end = fields.indexOf('', 2)
    // The last field is what follows the last NUL, which isn't complete yet.
    if (end === -1 || end === fields.length - 1) return null
    const [code, tree, ...conflicts] = fields.slice(0, end)
    return {
        answer: { isClean: code === '1', tree, conflicts },
        length: fields.slice(0, end + 1).join('\0').length + 1
    }
}

// A line naming the two trees, a ":modes hashes status" and a path for each change, then the "end" line sent.
const takeChanges: TakeAnswer<TreeChanges> = (output) => {
    let position = output.indexOf('\n') + 1
    if (position === 0) return null
    const start = position
    while (output[position] === ':') {
        const statusEnd = output.indexOf('\0', position)
        const pathEnd = statusEnd === -1 ? -1 : output.indexOf('\0', statusEnd + 1)
        if (pathEnd === -1) return null
        position = pathEnd + 1
    }
    if (!output.startsWith('end\n', position)) return null
    const changes = parseChanges(Buffer.from(output.slice(start, position), 'latin1')).get('')!
    return { answer: changes, length: position + 'end\n'.length }
}

function isSameChanges(first: TreeChanges, second: TreeChanges): boolean {
    return (
        first.size === second.size &&
        [...first].every(([path, { status, entry }]) => {
            const other = second.get(path)
            return (
                other?.status === status &&
                other.entry?.mode === entry?.mode &&
                other.entry?.hash === entry?.hash
            )
        })
    )
}

/**
 * Merges and compares trees, with one running git for all merges and one for all comparisons. Git older than 2.49
 * can't merge trees in a running git, and gets one command for each merge. Call `close` when done.
 */
export class TreeMerger {
    // null for a git that can't merge trees from its input.
    private merging?: Promise<GitStream | null>
    private comparing?: GitStream
    // The two trees each set of changes was read from.
    private readonly origins = new WeakMap<TreeChanges, { from: string; to: string }>()

    constructor(
        private readonly repository: GitRepository,
        private readonly emptyTree: string
    ) {}

    private async startMerging(): Promise<GitStream | null> {
        // Before 2.49, git holds back each answer from `merge-tree --stdin` until the input ends.
        if (!isGitVersionAtLeast(await readGitOutput(this.repository, ['version']), 2, 49)) return null
        return new GitStream(this.repository, ['merge-tree', '--stdin', '--no-messages'])
    }

    private stream(): Promise<GitStream | null> {
        this.merging ??= this.startMerging()
        return this.merging
    }

    private ask(stream: GitStream, base: string, ours: string, theirs: string): Promise<TreeMerge> {
        return stream.ask(`${base} -- ${ours} ${theirs}\n`, takeMerge)
    }

    /** The hash of the tree, writing it when git doesn't have it yet. */
    async hash(tree: PendingTree): Promise<string> {
        if (tree.writtenHash !== undefined) return tree.writtenHash
        if (tree.changes === undefined) return (tree.writtenHash = tree.base)
        // Merging the changes into `base` writes the tree without starting a process.
        const stream = await this.stream()
        const origin = this.origins.get(tree.changes)
        if (stream !== null && origin !== undefined) {
            const merge = await this.ask(stream, origin.from, origin.to, tree.base)
            if (merge.isClean && isSameChanges(await this.readChanges(tree.base, merge.tree), tree.changes)) {
                return (tree.writtenHash = merge.tree)
            }
        }
        const [written] = await writeTrees(this.repository, [tree], tree.base.length)
        return written
    }

    async readChanges(from: string, to: string): Promise<TreeChanges> {
        this.comparing ??= new GitStream(this.repository, [
            'diff-tree',
            '-r',
            '-z',
            '--no-renames',
            '--stdin'
        ])
        // A line that isn't a hash makes diff-tree write out its answer and repeat the line.
        const changes = await this.comparing.ask(`${from} ${to}\nend\n`, takeChanges)
        this.origins.set(changes, { from, to })
        return changes
    }

    /** Three-way merges two trees, with `base` as what both started from. */
    async merge(base: PendingTree, ours: PendingTree, theirs: PendingTree): Promise<TreeMerge> {
        const stream = await this.stream()
        if (stream !== null) {
            const baseHash = await this.hash(base)
            const oursHash = await this.hash(ours)
            return this.ask(stream, baseHash, oursHash, await this.hash(theirs))
        }
        const [, oursCommit, theirsCommit] = await writeThrowawayCommits(
            this.repository,
            [
                { tree: base, parents: [] },
                { tree: ours, parents: [0] },
                { tree: theirs, parents: [0] }
            ],
            this.emptyTree.length
        )
        return mergeCommits(this.repository, oursCommit, theirsCommit)
    }

    /** Merges two commits whose only merge base has the tree `baseTree`. */
    async mergeParents(
        first: { hash: string; tree: string },
        second: { hash: string; tree: string },
        baseTree: string
    ): Promise<TreeMerge> {
        const stream = await this.stream()
        return stream === null
            ? mergeCommits(this.repository, first.hash, second.hash)
            : this.ask(stream, baseTree, first.tree, second.tree)
    }

    async close(): Promise<void> {
        await Promise.all([this.comparing?.close(), this.merging?.then((stream) => stream?.close())])
    }
}
