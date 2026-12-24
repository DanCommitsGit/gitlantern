import parseDiff from 'parse-diff'
import type { CommandRecord } from '../../shared/command-record'
import { isNewUnstagedFile } from '../../shared/file-status'
import { applyPatchAction, type ApplyOperation, type PatchRequest } from '../../shared/git-actions'
import { buildPatch, type PatchDirection } from '../../shared/partial-patch'
import type { DiffHunk } from '../../shared/repository-types'
import { diffArguments, toHunk } from './file-diff'
import { runAction } from './run-action'
import { runGit, type GitRepository } from './run-git'

function isSameHunk(first: DiffHunk, second: DiffHunk): boolean {
    return (
        first.header === second.header &&
        first.lines.length === second.lines.length &&
        first.lines.every((line, index) => {
            const other = second.lines[index]
            return line.kind === other.kind && line.text === other.text
        })
    )
}

/**
 * Reads the file's diff again and returns a builder for the patch of the picked hunk or lines. Throws when the hunk is
 * no longer in the diff, and the builder throws when nothing picked is a change.
 */
export async function readPickedPatch(
    repository: GitRepository,
    { change, hunk, pickedLineIndexes }: PatchRequest,
    isStaged: boolean
): Promise<(direction: PatchDirection) => string> {
    if (change.status === 'U') throw new Error(`${change.path} has a conflict`)

    const result = await runGit({ ...repository, gitArguments: diffArguments(change, isStaged) })
    // --no-index exits 1 when the files differ, which is always true here.
    if (change.status === '?' ? result.exitCode > 1 : result.exitCode !== 0) {
        throw new Error(result.stderr.toString().trim())
    }

    const diffText = result.stdout.toString()
    const file = parseDiff(diffText)[0]
    const chunk = file?.chunks.find((candidate) => isSameHunk(toHunk(candidate), hunk))
    if (chunk === undefined) throw new Error(`${change.path} changed since its diff was shown. Try again.`)

    const patchFile = {
        path: change.path,
        mode: /^(?:new|deleted) file mode (\d+)$/m.exec(diffText)?.[1] ?? '100644',
        isNew: change.status === '?' || file.new === true,
        isDeleted: file.deleted === true
    }
    const patchHunk = {
        oldStart: chunk.oldStart,
        oldCount: chunk.oldLines,
        newStart: chunk.newStart,
        newCount: chunk.newLines,
        lines: chunk.changes.map((line) => line.content)
    }
    return (direction) => {
        const picked = pickedLineIndexes === null ? null : new Set(pickedLineIndexes)
        const patch = buildPatch(patchFile, patchHunk, picked, direction)
        if (patch === null) throw new Error('None of the picked lines is a change')
        return patch
    }
}

/** Stages, unstages or restores one hunk of a file's diff, or some of its changed lines, with `git apply`. */
export async function applyPatch(
    repository: GitRepository,
    request: PatchRequest & { operation: ApplyOperation }
): Promise<CommandRecord> {
    const { change, operation } = request
    if (operation === 'restore' && isNewUnstagedFile(change.status)) {
        throw new Error(`${change.path} is a new file, so there is nothing to restore it to`)
    }
    const patchOf = await readPickedPatch(repository, request, operation === 'unstage')
    return runAction(
        repository,
        applyPatchAction(operation, patchOf(operation === 'stage' ? 'forward' : 'reverse'))
    )
}
