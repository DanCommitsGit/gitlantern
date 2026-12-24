// The message of the commit a rebase stopped at, once the commits still to be folded into it are in.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { splitCommitMessage, type CommitMessage } from '../../shared/commit-message'
import { commitMessageText } from '../../shared/git-actions'
import { rebaseRunMessage, type RebaseCommitLine } from '../../shared/rebase-list'

export function isSameMessage(first: CommitMessage | null, second: CommitMessage | null): boolean {
    if (first === null || second === null) return first === second
    return first.summary === second.summary && first.description === second.description
}

export function messageText({ summary, description }: CommitMessage): string {
    return commitMessageText(summary, description)
}

export async function readMessageFile(folder: string, commitHash: string): Promise<CommitMessage | null> {
    const text = await readFile(join(folder, commitHash), 'utf8').catch(() => null)
    return text === null ? null : splitCommitMessage(text)
}

/**
 * A run as git makes its message, given the commits whose lines say `fixup -C` or `-c`. Such a line replaces the
 * message with its own. After a squash, it adds its own message as a squash does.
 */
export function applyReplacements(
    folded: RebaseCommitLine[],
    replacingHashes: ReadonlySet<string>
): { replacedBy: string | null; squashed: RebaseCommitLine[] } {
    let replacedBy: string | null = null
    const squashed: RebaseCommitLine[] = []
    for (const line of folded) {
        if (line.action === 'squash') squashed.push(line)
        else if (line.action === 'fixup' && replacingHashes.has(line.commitHash)) {
            if (squashed.length === 0) replacedBy = line.commitHash
            else squashed.push({ ...line, action: 'squash' })
        }
    }
    return { replacedBy, squashed }
}

/** git's default for `base` with the folded lines, or null when `base` stays as it is. */
export function defaultFoldMessage(
    base: CommitMessage,
    folded: RebaseCommitLine[],
    replacingHashes: ReadonlySet<string>,
    messageOf: (commitHash: string) => CommitMessage
): CommitMessage | null {
    const { replacedBy, squashed } = applyReplacements(folded, replacingHashes)
    const start = replacedBy === null ? base : messageOf(replacedBy)
    const target: RebaseCommitLine = { kind: 'commit', action: 'pick', commitHash: '', message: null }
    const message = rebaseRunMessage({ target, folded: squashed }, (commitHash) =>
        commitHash === '' ? start : messageOf(commitHash)
    )
    return message ?? (replacedBy === null ? null : start)
}
