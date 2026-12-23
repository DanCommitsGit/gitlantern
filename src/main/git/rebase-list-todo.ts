import { groupRebaseLines, type RebaseLine, type RebaseRun } from '../../shared/rebase-list'
import { sideCommitsFor, type ListedCommits } from './listed-commits'
import type { RawCommit } from './raw-commit'

export interface RebaseScript {
    todo: string
    // Each new message, under the hash of the commit git asks for it at.
    messages: Map<string, string>
    hasMerge: boolean
}

const NEW_ROOT = '[new root]'

interface ScriptInput {
    listed: ListedCommits
    // The commit the first line goes on, or null for a new first commit.
    startHash: string | null
    // Commits that count as being at `startHash`, from `readMovedHashes`.
    movedHashes: string[]
    lines: RebaseLine[]
    // The new message of each run's target that gets one.
    messages: ReadonlyMap<string, string>
    // The branches to move, by the commit they point at.
    movableBranches: ReadonlyMap<string, string[]>
    // Squash and fixup commits that change nothing. Folding one in would leave git's unfinished message on the commit.
    redundantHashes: ReadonlySet<string>
    // The commit of hand changes to fold into each merge that has any, by the merge's hash.
    handChanges: ReadonlyMap<string, string>
    // Merges git skips, where the commit of hand changes takes the merge's place.
    skippedMerges: ReadonlySet<string>
}

class Script {
    private readonly todo: string[] = []
    readonly messages = new Map<string, string>()
    // Where each old commit that was listed ends up, as a label or a hash.
    private readonly places = new Map<string, string>()
    private labelCount = 0
    private tip: string
    // Where HEAD is after the lines so far.
    private head: string
    private readonly hasMerge: boolean

    constructor(private readonly input: ScriptInput) {
        this.tip = input.startHash ?? NEW_ROOT
        this.head = this.tip
        for (const hash of input.movedHashes) this.places.set(hash, this.tip)
        this.hasMerge = hasMergeToMake(input.listed)
    }

    // A commit outside the list stays where it is.
    private placeOf(hash: string | undefined): string {
        if (hash === undefined) return NEW_ROOT
        const known = this.places.get(hash)
        if (known !== undefined) return known
        const { listed } = this.input
        return listed.leftOut.has(hash) ? this.placeOf(listed.commits.get(hash)!.parentHashes[0]) : hash
    }

    private reset(place: string): void {
        if (place !== this.head) this.todo.push(`reset ${place}`)
        this.head = place
    }

    // A merge whose parents don't change is kept as it is, and git then drops the fixup as changing nothing.
    private addMerge(commit: RawCommit, option: '-C' | '-c' = '-C'): void {
        const others = commit.parentHashes.slice(1).map((hash) => this.placeOf(hash))
        this.todo.push(`merge ${option} ${commit.hash} ${others.join(' ')}`)
        const handChanges = this.input.handChanges.get(commit.hash)
        if (handChanges === undefined) return
        const inPlace = option === '-c' ? 'reword' : 'pick'
        this.todo.push(`${this.input.skippedMerges.has(commit.hash) ? inPlace : 'fixup'} ${handChanges}`)
    }

    // Names where HEAD is now as the place of `hashes`, and moves the branches at them there.
    private finishCommits(hashes: string[]): void {
        if (this.hasMerge) {
            const label = `gitlantern-${++this.labelCount}`
            this.todo.push(`label ${label}`)
            this.head = label
            for (const hash of hashes) this.places.set(hash, label)
        }
        for (const name of hashes.flatMap((hash) => this.input.movableBranches.get(hash) ?? [])) {
            this.todo.push(`update-ref refs/heads/${name}`)
        }
    }

    private addSides(parentHashes: string[]): void {
        for (const commit of sideCommitsFor(this.input.listed, parentHashes, this.places)) {
            if (this.input.listed.leftOut.has(commit.hash)) continue
            this.reset(this.placeOf(commit.parentHashes[0]))
            if (commit.parentHashes.length > 1) this.addMerge(commit)
            else this.todo.push(`pick ${commit.hash}`)
            this.head = ''
            this.finishCommits([commit.hash])
        }
    }

    private addRun({ target, folded }: RebaseRun): void {
        const commit = this.input.listed.commits.get(target.commitHash)!
        const message = this.input.messages.get(commit.hash)
        const isMerge = commit.parentHashes.length > 1
        const isEdit = target.kind === 'commit' && target.action === 'edit'
        const kept = folded.filter((line) => !this.input.redundantHashes.has(line.commitHash))
        // git asks for the message at the commit itself. For an edit, or a merge with commits folded in, it asks at the
        // last of those commits.
        // shortcut: an "edit" commit whose folded commits all change nothing keeps its message, until git has a way to ask.
        const rewords = message !== undefined && !isEdit && (!isMerge || kept.length === 0)
        const squashedHash = message !== undefined && !rewords ? kept.at(-1)?.commitHash : undefined

        if (isMerge) {
            this.addSides(commit.parentHashes.slice(1))
            this.reset(this.tip)
            this.addMerge(commit, rewords ? '-c' : '-C')
        } else {
            this.reset(this.tip)
            this.todo.push(`${isEdit ? 'edit' : rewords ? 'reword' : 'pick'} ${commit.hash}`)
        }
        const inPlaceOfMerge = this.input.skippedMerges.has(commit.hash)
            ? this.input.handChanges.get(commit.hash)
            : undefined
        if (rewords) this.messages.set(inPlaceOfMerge ?? commit.hash, message)
        for (const { commitHash } of folded) {
            if (this.input.redundantHashes.has(commitHash)) this.todo.push(`drop ${commitHash}`)
            else this.todo.push(`${commitHash === squashedHash ? 'squash' : 'fixup'} ${commitHash}`)
        }
        if (squashedHash !== undefined) this.messages.set(squashedHash, message!)
        this.head = ''
        this.finishCommits([commit.hash, ...folded.map((line) => line.commitHash)])
        if (this.hasMerge) this.tip = this.head
        else this.head = this.tip
    }

    private addDropped(hashes: string[]): void {
        for (const hash of hashes) {
            this.todo.push(`drop ${hash}`)
            this.places.set(hash, this.tip)
        }
    }

    build(): RebaseScript {
        const { leadingDroppedHashes, runs } = groupRebaseLines(this.input.lines)
        this.addDropped(leadingDroppedHashes)
        for (const run of runs) {
            this.addRun(run)
            this.addDropped(run.droppedHashes)
        }
        return {
            todo: this.todo.map((line) => `${line}\n`).join(''),
            messages: this.messages,
            hasMerge: this.hasMerge
        }
    }
}

/** Whether git's rebase of the list has a merge to make. */
export function hasMergeToMake({ commits, leftOut }: ListedCommits): boolean {
    return [...commits.values()].some((commit) => commit.parentHashes.length > 1 && !leftOut.has(commit.hash))
}

/** The list for git's rebase that makes the same history as the request's lines. */
export function writeRebaseScript(input: ScriptInput): RebaseScript {
    return new Script(input).build()
}
