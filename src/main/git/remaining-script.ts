// The list git is given for a changed set of remaining commits, and the new messages that go with it.
import type { CommitMessage } from '../../shared/commit-message'
import { isFold, rebaseRunMessage, type RebaseCommitLine } from '../../shared/rebase-list'
import type { RemainingLine, RemainingStretch } from '../../shared/remaining-commits'
import type { MadeLabels } from './made-labels'
import { isLeadingFold, type RemainingState } from './read-remaining-commits'
import { planRun } from './rebase-run-plan'
import type { HiddenEntry, Segment, TodoUnit } from './remaining-todo'
import { applyReplacements, defaultFoldMessage, isSameMessage, messageText } from './stopped-message'

export interface RemainingScript {
    todo: string
    // Each message git may ask for, under the hash of the commit it asks at.
    messages: Map<string, string>
    // Whether git needs GitLantern's messages and settings for this list.
    needsMessages: boolean
    // What was chosen for each commit of the list.
    lines: RebaseCommitLine[]
}

export const idOf = (line: RemainingLine): string => (line.kind === 'command' ? line.id : line.commitHash)

interface Placed {
    unit: TodoUnit
    line: RemainingLine
}

// A commit or merge that stays, with the lines after it up to the next one. The first has no target.
interface Group {
    target: Placed | null
    members: Placed[]
}

function toGroups(placed: Placed[]): Group[] {
    const groups: Group[] = [{ target: null, members: [] }]
    for (const item of placed) {
        const { line } = item
        const isTarget =
            line.kind === 'merge' || (line.kind === 'commit' && line.action !== 'drop' && !isFold(line))
        if (isTarget) groups.push({ target: item, members: [] })
        else groups.at(-1)!.members.push(item)
    }
    return groups
}

function isSameLine(first: RemainingLine, second: RemainingLine): boolean {
    if (idOf(first) !== idOf(second)) return false
    if (first.kind === 'command' && second.kind === 'command') return first.text === second.text
    if (first.kind !== 'commit' || second.kind !== 'commit') return true
    return first.action === second.action && isSameMessage(first.message, second.message)
}

// What a "merge -C <hash> <label>... # subject" line merges in.
function mergedBy(text: string): string[] {
    return text.split(' # ')[0].split(' ').slice(3)
}

class Writer {
    private readonly todo: string[] = []
    private readonly messages = new Map<string, string>()
    private readonly needsMessages: boolean
    private readonly original = new Map<string, RemainingLine>()
    // What HEAD has in its history after the lines written so far: the listed commits, and the labels already made.
    // The same for each label.
    private reached: Set<string>
    private readonly labels: Map<string, Set<string>>

    constructor(
        private readonly state: RemainingState,
        private readonly stretches: RemainingStretch['lines'][],
        private readonly stoppedMessage: CommitMessage | null,
        // Commits that change nothing by themselves.
        private readonly emptyHashes: ReadonlySet<string>,
        made: MadeLabels
    ) {
        const lines = stretches.flat()
        this.needsMessages =
            state.folder !== null ||
            stoppedMessage !== null ||
            lines.some(
                (line) => line.kind === 'commit' && (line.action === 'squash' || line.message !== null)
            )
        this.reached = new Set(made.head)
        this.labels = new Map([...made.labels].map(([name, has]) => [name, new Set(has)]))
        for (const line of state.commits.stretches.flatMap((stretch) => stretch.lines)) {
            this.original.set(idOf(line), line)
        }
    }

    private readonly messageOf = (commitHash: string): CommitMessage => this.state.messages.get(commitHash)!

    private add(text: string): void {
        const [command, first, second] = text.split(' ')
        if (command === 'reset') this.reached = new Set(this.labels.get(first))
        else if (command === 'label') this.labels.set(first, new Set(this.reached))
        else if (command === 'pick' || command === 'reword' || command === 'edit') this.reached.add(first)
        else if (command === 'merge' && !this.isSkippedMerge(text)) {
            for (const label of mergedBy(text))
                this.labels.get(label)?.forEach((hash) => this.reached.add(hash))
            this.reached.add(second)
        }
        this.todo.push(text)
    }

    // git leaves out a merge with nothing to merge in, so a commit folded into that merge would go into the one before it.
    private isSkippedMerge(text: string): boolean {
        return mergedBy(text).every((label) => {
            const merged = this.labels.get(label)
            return merged !== undefined && [...merged].every((hash) => this.reached.has(hash))
        })
    }

    // Whether the group is one git's list already has, with nothing about it changed.
    private isUnchanged({ target, members }: Group, originalGroups: Group[]): boolean {
        const was = originalGroups.find((group) =>
            target === null ? group.target === null : group.target?.unit === target.unit
        )
        const all = target === null ? members : [target, ...members]
        const before =
            was === undefined ? [] : was.target === null ? was.members : [was.target, ...was.members]
        return (
            all.length === before.length &&
            all.every((item, index) => isSameLine(item.line, before[index].line))
        )
    }

    private addGroup(group: Group, segment: Segment, isFirstSegment: boolean, originalGroups: Group[]): void {
        const { target, members } = group
        const folded = members.map((item) => item.line).filter(isLeadingFold)
        const isStopped = target === null && isFirstSegment
        let unchanged = this.isUnchanged(group, originalGroups)
        if (isStopped && folded.length > 0) {
            unchanged &&= isSameMessage(this.stoppedMessage, this.state.commits.stoppedMessage)
        }

        // `fixup -C` and `fixup -c` give the commit the folded commit's message.
        const { replacedBy, squashed } = applyReplacements(folded, this.state.replacingHashes)
        let message: CommitMessage | null = null
        if (isStopped) {
            if (folded.length > 0 || this.state.hasSquashRun) {
                const { stoppedBase, replacingHashes } = this.state
                // git takes a replacing commit's message by itself when nothing is squashed.
                if (squashed.length > 0 || replacedBy === null) {
                    message = defaultFoldMessage(stoppedBase, folded, replacingHashes, this.messageOf)
                }
                message = this.stoppedMessage ?? message
                if (this.state.hasSquashRun) {
                    message ??= replacedBy === null ? stoppedBase : this.messageOf(replacedBy)
                }
            }
        } else if (target !== null && target.line.kind !== 'command') {
            message = rebaseRunMessage({ target: target.line, folded: squashed }, (hash) =>
                this.messageOf(hash === idOf(target.line) ? (replacedBy ?? hash) : hash)
            )
        }

        // git opens the editor on a `fixup -c`, where GitLantern's settings would keep git's comment lines.
        const replacing = members.find((item) => idOf(item.line) === replacedBy)
        if (this.needsMessages && replacing?.unit.entries[0].option === '-c') {
            message ??= this.messageOf(idOf(replacing.line))
        }

        // git's list already says which commits are folded in as dropped, when nothing around them changed.
        let redundantHashes: ReadonlySet<string> = unchanged
            ? new Set(
                  members
                      .filter((item) => isLeadingFold(item.line) && item.unit.entries[0].command === 'drop')
                      .map((item) => idOf(item.line))
              )
            : this.emptyHashes
        // For the stopped commit, or one git stops to edit, git asks for a message only at a commit folded into it.
        const asksAtFold = isStopped || (target?.line.kind === 'commit' && target.line.action === 'edit')
        if (message !== null && asksAtFold && folded.every((line) => redundantHashes.has(line.commitHash))) {
            redundantHashes = new Set()
        }
        const targetLine: RebaseCommitLine =
            target?.line.kind === 'commit'
                ? target.line
                : // The stopped commit takes folds as an "edit" line does.
                  { kind: 'commit', action: isStopped ? 'edit' : 'pick', commitHash: '', message: null }
        const plan = planRun(
            { target: targetLine, folded },
            {
                hasMessage: message !== null,
                isMerge: target?.line.kind === 'merge',
                redundantHashes
            }
        )

        if (message !== null) {
            const lastFold = folded.findLast((line) => !redundantHashes.has(line.commitHash))?.commitHash
            const asksAtTarget = target !== null && plan.rewords
            const askedHash =
                (asksAtTarget ? undefined : lastFold) ??
                (target === null ? this.state.stoppedHash : idOf(target.line))
            this.messages.set(askedHash, messageText(message))
        }

        // git asks for a message only at some commands, so a run that has a message is written with one of those.
        const keepsText = unchanged && (!this.needsMessages || message === null)
        const written = (item: Placed): string[] => {
            const { line, unit } = item
            const [first, ...rest] = unit.entries
            if (line.kind === 'command') return [line.text]
            if (line.kind === 'merge' && plan.rewords && item === target) {
                return [first.text.replace(/^merge -C /, 'merge -c '), ...rest.map((entry) => entry.text)]
            }
            if (line.kind !== 'commit' || keepsText) return unit.entries.map((entry) => entry.text)
            const hash = line.commitHash
            if (item === target) {
                const keepsReword =
                    !this.needsMessages && line.action === 'reword' && first.command === 'reword'
                return [
                    `${keepsReword ? 'reword' : plan.command} ${hash}`,
                    ...rest.map((entry) => entry.text)
                ]
            }
            const fold = plan.folds.find((candidate) => candidate.commitHash === hash)
            if (fold === undefined) return [`drop ${hash}`]
            // With a message of its own for the run, `fixup -C` would replace it and `fixup -c` would ask again.
            const keepsOption = message === null && first.command === 'fixup' && first.option !== null
            return [keepsOption ? first.text : `${fold.command} ${hash}`]
        }

        if (
            target?.line.kind === 'merge' &&
            folded.length > 0 &&
            this.isSkippedMerge(target.unit.entries[0].text)
        ) {
            throw new Error('Nothing is left to merge in, so no commit can be squashed into that merge')
        }
        const items = target === null ? members : [target, ...members]
        const hidden: HiddenEntry[] = [
            ...(target === null ? segment.head : []),
            // The branch at a dropped commit stays.
            ...items.flatMap(({ line, unit }) =>
                unit.hidden.filter(
                    ({ entry }) =>
                        entry.command !== 'update-ref' || line.kind !== 'commit' || line.action !== 'drop'
                )
            )
        ].sort((first, second) => first.position - second.position)
        const trailingStart = items.findLastIndex((item) => item.line.kind !== 'command') + 1
        const writeItems = (some: Placed[]): void => {
            for (const item of some) {
                written(item).forEach((text) => this.add(text))
            }
        }
        writeItems(items.slice(0, trailingStart))
        for (const { entry, isAfterCommand } of hidden) if (!isAfterCommand) this.add(entry.text)
        writeItems(items.slice(trailingStart))
        for (const { entry, isAfterCommand } of hidden) if (isAfterCommand) this.add(entry.text)
    }

    write(): RemainingScript {
        let stretchIndex = 0
        const lines: RebaseCommitLine[] = []
        this.state.segments.forEach((segment, segmentIndex) => {
            const units = new Map(segment.units.map((unit) => [idOf(unit.line), unit]))
            const stretch = segment.units.length === 0 ? [] : this.stretches[stretchIndex++]
            const placed = stretch.map((line) => ({ unit: units.get(idOf(line))!, line }))
            const originalGroups = toGroups(segment.units.map((unit) => ({ unit, line: unit.line })))
            if (segment.opener !== null) this.add(segment.opener.text)
            segment.fixed.forEach((entry) => this.add(entry.text))
            for (const group of toGroups(placed)) {
                this.addGroup(group, segment, segmentIndex === 0, originalGroups)
            }
            segment.tail.forEach(({ entry }) => this.add(entry.text))
            lines.push(...stretch.filter((line) => line.kind === 'commit'))
        })
        return {
            // git takes an empty list as a wish to change nothing.
            todo: this.todo.length === 0 ? 'noop\n' : this.todo.map((line) => `${line}\n`).join(''),
            messages: this.messages,
            needsMessages: this.needsMessages,
            lines
        }
    }
}

export function writeRemainingScript(
    state: RemainingState,
    stretches: RemainingStretch['lines'][],
    stoppedMessage: CommitMessage | null,
    emptyHashes: ReadonlySet<string>,
    made: MadeLabels
): RemainingScript {
    return new Writer(state, stretches, stoppedMessage, emptyHashes, made).write()
}
